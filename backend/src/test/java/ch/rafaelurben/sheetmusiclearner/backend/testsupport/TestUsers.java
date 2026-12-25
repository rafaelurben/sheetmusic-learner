/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.testsupport;

import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.oidc.StandardClaimNames;
import org.springframework.security.oauth2.jwt.Jwt;

/** Testing utility providing helpers for testing with users. */
public final class TestUsers {

  private TestUsers() {}

  public static User createUser(UUID userId) {
    return User.builder()
        .id(userId)
        .firstName(RandomUtils.string(10, 30))
        .lastName(RandomUtils.string(10, 30))
        .email("%s@example.test".formatted(userId))
        .avatarUrl("https://example.test/avatar/%s".formatted(userId))
        .build();
  }

  public static Authentication authentication(User user) {
    Jwt.Builder jwtBuilder =
        Jwt.withTokenValue("test-token-%s".formatted(user.getId()))
            .header("alg", "none")
            .claim(StandardClaimNames.SUB, user.getId().toString());

    if (user.getFirstName() != null) {
      jwtBuilder.claim(StandardClaimNames.GIVEN_NAME, user.getFirstName());
    }
    if (user.getLastName() != null) {
      jwtBuilder.claim(StandardClaimNames.FAMILY_NAME, user.getLastName());
    }
    if (user.getEmail() != null) {
      jwtBuilder.claim(StandardClaimNames.EMAIL, user.getEmail());
    }
    if (user.getAvatarUrl() != null) {
      jwtBuilder.claim(StandardClaimNames.PICTURE, user.getAvatarUrl());
    }

    return new UsernamePasswordAuthenticationToken(jwtBuilder.build(), null, List.of());
  }

  public static void setCurrentUser(User user) {
    SecurityContext context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(authentication(user));
    SecurityContextHolder.setContext(context);
  }

  public static void clearCurrentUser() {
    SecurityContextHolder.clearContext();
  }

  public static <T> T runAs(User user, Supplier<T> supplier) {
    SecurityContext previousContext = SecurityContextHolder.getContext();
    try {
      setCurrentUser(user);
      return supplier.get();
    } finally {
      SecurityContextHolder.setContext(previousContext);
    }
  }
}
