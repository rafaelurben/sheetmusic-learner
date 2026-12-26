/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.oidc.StandardClaimNames;
import org.springframework.security.oauth2.jwt.Jwt;

class UserServiceTest extends BaseSpringBootTest {

  @Autowired private UserRepository userRepository;

  @Autowired private UserService userService;

  private void setCurrentJwt(Jwt jwt) {
    SecurityContext context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(new UsernamePasswordAuthenticationToken(jwt, null, List.of()));
    SecurityContextHolder.setContext(context);
  }

  @Test
  void testGetCurrentUserDtoNewUserUpdateFalse() {
    UUID user1Id = UUID.randomUUID();
    User user1a = TestUsers.createUser(user1Id);
    TestUsers.setCurrentUser(user1a);

    UserDto userResult = userService.getCurrentUserDto(false);
    assertEquals(user1a.getId(), userResult.getId());
    assertEquals(user1a.getFirstName(), userResult.getFirstName());
    assertEquals(user1a.getLastName(), userResult.getLastName());
  }

  @Test
  void testGetCurrentUserDtoNewUserUpdateTrue() {
    UUID user1Id = UUID.randomUUID();
    User user1a = TestUsers.createUser(user1Id);
    TestUsers.setCurrentUser(user1a);

    UserDto userResult = userService.getCurrentUserDto(true);
    assertEquals(user1a.getId(), userResult.getId());
    assertEquals(user1a.getFirstName(), userResult.getFirstName());
    assertEquals(user1a.getLastName(), userResult.getLastName());
  }

  @Test
  void testGetCurrentUserDtoExistingUserUpdateFalse() {
    UUID user1Id = UUID.randomUUID();
    User user1a = TestUsers.createUser(user1Id);
    User user1b = TestUsers.createUser(user1Id);

    userRepository.save(user1a);

    TestUsers.setCurrentUser(user1b);

    UserDto userResult = userService.getCurrentUserDto(false);
    assertEquals(user1a.getId(), userResult.getId());
    assertEquals(user1a.getFirstName(), userResult.getFirstName());
    assertEquals(user1a.getLastName(), userResult.getLastName());
  }

  @Test
  void testGetCurrentUserDtoExistingUserUpdateTrue() {
    UUID user1Id = UUID.randomUUID();
    User user1a = TestUsers.createUser(user1Id);
    User user1b = TestUsers.createUser(user1Id);

    userRepository.save(user1a);

    TestUsers.setCurrentUser(user1b);

    UserDto userResult = userService.getCurrentUserDto(true);
    assertEquals(user1b.getId(), userResult.getId());
    assertEquals(user1b.getFirstName(), userResult.getFirstName());
    assertEquals(user1b.getLastName(), userResult.getLastName());
  }

  @Test
  void testGetCurrentUserDtoNameOnlyClaim() {
    UUID userId = UUID.randomUUID();
    String email = "%s@example.test".formatted(userId);
    String picture = "https://example.test/avatar/%s".formatted(userId);
    Jwt jwt =
        Jwt.withTokenValue("test-token-%s".formatted(userId))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, userId.toString())
            .claim(StandardClaimNames.NAME, "Rafael Urben")
            .claim(StandardClaimNames.EMAIL, email)
            .claim(StandardClaimNames.PICTURE, picture)
            .build();
    setCurrentJwt(jwt);

    UserDto userResult = userService.getCurrentUserDto(true);
    assertEquals(userId, userResult.getId());
    assertEquals("Rafael", userResult.getFirstName());
    assertEquals("Urben", userResult.getLastName());
    assertEquals(email, userResult.getEmail());
    assertEquals(picture, userResult.getAvatarUrl().toString());
  }

  @Test
  void testGetCurrentUserDtoSingleWordNameClaim() {
    UUID userId = UUID.randomUUID();
    Jwt jwt =
        Jwt.withTokenValue("test-token-%s".formatted(userId))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, userId.toString())
            .claim(StandardClaimNames.NAME, "Madonna")
            .build();
    setCurrentJwt(jwt);

    UserDto userResult = userService.getCurrentUserDto(true);
    assertEquals(userId, userResult.getId());
    assertEquals("Madonna", userResult.getFirstName());
    assertNull(userResult.getLastName());
  }

  @Test
  void testGetCurrentUserDtoGivenNameEqualsFullNameClaim() {
    UUID userId = UUID.randomUUID();
    Jwt jwt =
        Jwt.withTokenValue("test-token-%s".formatted(userId))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, userId.toString())
            .claim(StandardClaimNames.GIVEN_NAME, "Rafael Urben")
            .claim(StandardClaimNames.NAME, "Rafael Urben")
            .build();
    setCurrentJwt(jwt);

    UserDto userResult = userService.getCurrentUserDto(true);
    assertEquals(userId, userResult.getId());
    assertEquals("Rafael", userResult.getFirstName());
    assertEquals("Urben", userResult.getLastName());
  }

  @Test
  void testGetCurrentUserDtoMissingProfileClaims() {
    UUID userId = UUID.randomUUID();
    Jwt jwt =
        Jwt.withTokenValue("test-token-%s".formatted(userId))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, userId.toString())
            .build();
    setCurrentJwt(jwt);

    UserDto userResult = userService.getCurrentUserDto(true);
    assertEquals(userId, userResult.getId());
    assertNull(userResult.getFirstName());
    assertNull(userResult.getLastName());
    assertNull(userResult.getEmail());
    assertNull(userResult.getAvatarUrl());
  }

  @Test
  void testGetCurrentUserDtoTrimsClaimWhitespace() {
    UUID userId = UUID.randomUUID();
    Jwt jwt =
        Jwt.withTokenValue("test-token-%s".formatted(userId))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, userId.toString())
            .claim(StandardClaimNames.GIVEN_NAME, "  Rafael  ")
            .claim(StandardClaimNames.FAMILY_NAME, " Urben ")
            .claim(StandardClaimNames.EMAIL, " %s@example.test ".formatted(userId))
            .claim(StandardClaimNames.PICTURE, " https://example.test/avatar/%s ".formatted(userId))
            .build();
    setCurrentJwt(jwt);

    UserDto userResult = userService.getCurrentUserDto(true);
    assertEquals(userId, userResult.getId());
    assertEquals("Rafael", userResult.getFirstName());
    assertEquals("Urben", userResult.getLastName());
    assertEquals("%s@example.test".formatted(userId), userResult.getEmail());
    assertEquals(
        "https://example.test/avatar/%s".formatted(userId), userResult.getAvatarUrl().toString());
  }

  @Test
  void testGetUserDtoByEmailExists() {
    UUID user1Id = UUID.randomUUID();
    User user1 = TestUsers.createUser(user1Id);

    userRepository.save(user1);

    UserDto userResult = userService.getUserDtoByEmail(user1.getEmail());
    assertEquals(user1.getId(), userResult.getId());
    assertEquals(user1.getFirstName(), userResult.getFirstName());
  }

  @Test
  void testGetUserDtoByEmailDoesNotExist() {
    assertThrows(ObjectNotFoundException.class, () -> userService.getUserDtoByEmail("nonexistent"));
  }

  @Test
  void testGetUserDtoByEmailInvalidParams() {
    assertThrows(BadRequestException.class, () -> userService.getUserDtoByEmail(""));
    assertThrows(BadRequestException.class, () -> userService.getUserDtoByEmail(null));
  }
}
