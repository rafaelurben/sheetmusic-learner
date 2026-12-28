/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static ch.rafaelurben.sheetmusiclearner.backend.utils.JwtUtils.extractUserId;
import static ch.rafaelurben.sheetmusiclearner.backend.utils.JwtUtils.getJwtPrincipal;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.UserNotInitializedException;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.UserMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.oidc.StandardClaimNames;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

  private static final int MAX_SYNC_ATTEMPTS = 3;

  private final UserMapper userMapper;
  private final UserRepository userRepository;

  @Lazy private final UserServiceImpl thisProxy;

  private record ResolvedName(String firstName, String lastName) {}

  private String normalizeClaim(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    return value.trim();
  }

  private ResolvedName resolveName(Jwt principal) {
    String givenName = normalizeClaim(principal.getClaimAsString(StandardClaimNames.GIVEN_NAME));
    String familyName = normalizeClaim(principal.getClaimAsString(StandardClaimNames.FAMILY_NAME));
    String fullName = normalizeClaim(principal.getClaimAsString(StandardClaimNames.NAME));

    if (givenName != null && familyName != null) {
      return new ResolvedName(givenName, familyName);
    }

    if (givenName != null) {
      if (fullName != null && fullName.startsWith(givenName + " ")) {
        String remaining = normalizeClaim(fullName.substring(givenName.length()));
        return new ResolvedName(givenName, remaining);
      }
      if (fullName != null && fullName.equals(givenName)) {
        String[] parts = fullName.split("\\s+", 2);
        if (parts.length == 2) {
          return new ResolvedName(parts[0], parts[1]);
        }
      }
      return new ResolvedName(givenName, null);
    }

    if (familyName != null) {
      if (fullName != null && fullName.endsWith(" " + familyName)) {
        String remaining =
            normalizeClaim(fullName.substring(0, fullName.length() - familyName.length()));
        return new ResolvedName(remaining, familyName);
      }
      return new ResolvedName(null, familyName);
    }

    if (fullName != null) {
      String[] parts = fullName.split("\\s+", 2);
      return parts.length == 2
          ? new ResolvedName(parts[0], parts[1])
          : new ResolvedName(parts[0], null);
    }

    return new ResolvedName(null, null);
  }

  /**
   * Create or update a user entity from the given JWT claims in an isolated transaction.
   *
   * @param principal the JWT containing the user's claims
   * @return the persisted user entity
   */
  @Transactional(propagation = Propagation.REQUIRES_NEW, isolation = Isolation.READ_COMMITTED)
  protected User upsertUserEntity(Jwt principal) {
    UUID uuid = extractUserId(principal);

    Optional<User> userOptional = userRepository.findById(uuid);
    User user = userOptional.orElseGet(() -> User.builder().id(uuid).build());

    ResolvedName resolvedName = resolveName(principal);
    user.setFirstName(resolvedName.firstName());
    user.setLastName(resolvedName.lastName());
    user.setEmail(normalizeClaim(principal.getClaimAsString(StandardClaimNames.EMAIL)));
    user.setAvatarUrl(normalizeClaim(principal.getClaimAsString(StandardClaimNames.PICTURE)));

    return userRepository.saveAndFlush(user);
  }

  @Override
  public User syncCurrentUserEntity() {
    Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
    Jwt principal = getJwtPrincipal(authentication);

    DataIntegrityViolationException lastException = null;
    for (int attempt = 1; attempt <= MAX_SYNC_ATTEMPTS; attempt++) {
      try {
        return thisProxy.upsertUserEntity(principal);
      } catch (DataIntegrityViolationException ex) {
        log.warn(
            "Concurrent user sync conflict for subject {} (attempt {}/{})",
            principal.getSubject(),
            attempt,
            MAX_SYNC_ATTEMPTS);
        lastException = ex;
      }
    }
    throw lastException;
  }

  @Override
  public UserDto syncCurrentUserDto() {
    return userMapper.toDto(syncCurrentUserEntity());
  }

  @Override
  @Transactional(readOnly = true)
  public User getUserEntity(Authentication authentication) {
    Jwt principal = getJwtPrincipal(authentication);
    UUID uuid = extractUserId(principal);
    return userRepository
        .findById(uuid)
        .orElseThrow(
            () ->
                new UserNotInitializedException(
                    "User profile is not initialized. Call POST /api/v1/users/me/sync first."));
  }

  @Override
  @Transactional(readOnly = true)
  public User getCurrentUserEntity() {
    Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
    return getUserEntity(authentication);
  }

  @Override
  @Transactional(readOnly = true)
  public UserDto getCurrentUserDto() {
    return userMapper.toDto(getCurrentUserEntity());
  }

  @Override
  @Transactional(readOnly = true)
  public UserDto getUserDtoByEmail(String email) {
    if (email == null || email.isBlank()) {
      throw new BadRequestException(ErrorCode.EMAIL_BLANK, "Email must not be blank");
    }

    User user =
        userRepository
            .findByEmailIgnoreCase(email.trim())
            .orElseThrow(() -> new ObjectNotFoundException("User not found"));

    return userMapper.toDto(user);
  }
}
