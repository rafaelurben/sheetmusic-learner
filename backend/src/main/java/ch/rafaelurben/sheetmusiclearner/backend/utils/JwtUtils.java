/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.utils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;

/** Utils for working with {@link Jwt} */
@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class JwtUtils {

  public static final String ROLES_CLAIM = "roles";
  public static final String ROLE_ADMIN = "ADMIN";
  public static final String ROLE_PREFIX = "ROLE_";

  /**
   * Extract the {@link Jwt} principal from the given {@link Authentication}.
   *
   * @throws AuthenticationServiceException if authentication or the principal are null.
   */
  public static Jwt getJwtPrincipal(final Authentication authentication) {
    if (authentication == null) {
      throw new AuthenticationServiceException("No authentication found");
    }
    Jwt principal = (Jwt) authentication.getPrincipal();
    if (principal == null) {
      throw new AuthenticationServiceException("No principal found");
    }
    return principal;
  }

  /** Extract the user ID from the given {@link Jwt} principal. */
  public static UUID extractUserId(final Jwt principal) {
    return UUID.fromString(principal.getSubject());
  }

  /**
   * Extract role names from the {@code roles} claim of the given {@link Jwt}. Supports both a
   * collection of strings (e.g. {@code ["ADMIN"]}) and a single string value.
   */
  public static Set<String> extractRoles(final Jwt principal) {
    if (principal == null) {
      return Set.of();
    }
    Object rawRoles = principal.getClaim(ROLES_CLAIM);
    if (rawRoles == null) {
      return Set.of();
    }

    Set<String> roles = new LinkedHashSet<>();
    if (rawRoles instanceof Collection<?> collection) {
      for (Object item : collection) {
        if (item != null) {
          String trimmed = item.toString().trim();
          if (!trimmed.isEmpty()) {
            roles.add(trimmed);
          }
        }
      }
    } else if (rawRoles instanceof String roleString) {
      String trimmed = roleString.trim();
      if (!trimmed.isEmpty()) {
        roles.add(trimmed);
      }
    }
    return Set.copyOf(roles);
  }

  /**
   * Create a {@link JwtAuthenticationConverter} that retains default scope authorities and maps the
   * {@code roles} claim entries to {@code ROLE_<role>} authorities.
   */
  public static JwtAuthenticationConverter createJwtAuthenticationConverter() {
    JwtGrantedAuthoritiesConverter defaultConverter = new JwtGrantedAuthoritiesConverter();
    JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(
        jwt -> {
          List<GrantedAuthority> authorities = new ArrayList<>();
          Collection<GrantedAuthority> defaultAuthorities = defaultConverter.convert(jwt);
          if (defaultAuthorities != null) {
            authorities.addAll(defaultAuthorities);
          }
          for (String role : extractRoles(jwt)) {
            String authority = role.startsWith(ROLE_PREFIX) ? role : ROLE_PREFIX + role;
            authorities.add(new SimpleGrantedAuthority(authority));
          }
          return authorities;
        });
    return converter;
  }
}
