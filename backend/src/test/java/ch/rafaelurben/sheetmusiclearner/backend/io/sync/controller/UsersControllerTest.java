/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.sync.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.UserNotInitializedException;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.oidc.StandardClaimNames;
import org.springframework.security.oauth2.jwt.Jwt;

class UsersControllerTest extends BaseSpringBootTest {

  @Autowired private UsersController usersController;

  @Autowired private UserRepository userRepository;

  private void setCurrentJwt(Jwt jwt) {
    SecurityContext context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(new UsernamePasswordAuthenticationToken(jwt, null, List.of()));
    SecurityContextHolder.setContext(context);
  }

  @Test
  void testGetCurrentUserUninitializedThrows() {
    UUID userId = UUID.randomUUID();
    Jwt jwt =
        Jwt.withTokenValue("test-token-%s".formatted(userId))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, userId.toString())
            .build();
    setCurrentJwt(jwt);

    assertThrows(UserNotInitializedException.class, () -> usersController.getCurrentUser());
  }

  @Test
  void testSyncCurrentUserWithMissingProfileClaims() {
    UUID userId = UUID.randomUUID();
    Jwt jwt =
        Jwt.withTokenValue("test-token-%s".formatted(userId))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, userId.toString())
            .build();
    setCurrentJwt(jwt);

    UserDto result = usersController.syncCurrentUser();

    assertEquals(userId, result.getId());
    assertNull(result.getFirstName());
    assertNull(result.getLastName());
    assertNull(result.getEmail());
    assertNull(result.getAvatarUrl());

    UserDto fetched = usersController.getCurrentUser();
    assertEquals(userId, fetched.getId());
  }

  @Test
  void testSyncCurrentUserWithNameOnlyClaim() {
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

    UserDto result = usersController.syncCurrentUser();

    assertEquals(userId, result.getId());
    assertEquals("Rafael", result.getFirstName());
    assertEquals("Urben", result.getLastName());
    assertEquals(email, result.getEmail());
    assertEquals(picture, result.getAvatarUrl().toString());
  }

  @Test
  void testGetUserByEmailWithNullNames() {
    UUID userId = UUID.randomUUID();
    String email = "%s@example.test".formatted(userId);
    userRepository.saveAndFlush(
        User.builder().id(userId).firstName(null).lastName(null).email(email).build());

    UserDto result = usersController.getUserByEmail(email);

    assertEquals(userId, result.getId());
    assertNull(result.getFirstName());
    assertNull(result.getLastName());
    assertEquals(email, result.getEmail());
  }
}
