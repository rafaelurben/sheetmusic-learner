/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.utils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.core.oidc.StandardClaimNames;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;

class JwtUtilsTest {

  private final JwtAuthenticationConverter converter = JwtUtils.createJwtAuthenticationConverter();

  private Jwt.Builder baseJwt() {
    return Jwt.withTokenValue("test-token")
        .header("alg", "none")
        .claim(StandardClaimNames.SUB, UUID.randomUUID().toString());
  }

  @Test
  void testExtractRolesFromListClaim() {
    Jwt jwt = baseJwt().claim("roles", List.of("ADMIN", "USER")).build();

    assertEquals(Set.of("ADMIN", "USER"), JwtUtils.extractRoles(jwt));
  }

  @Test
  void testExtractRolesFromSingleStringClaim() {
    Jwt jwt = baseJwt().claim("roles", "ADMIN").build();

    assertEquals(Set.of("ADMIN"), JwtUtils.extractRoles(jwt));
  }

  @Test
  void testExtractRolesMissingClaim() {
    Jwt jwt = baseJwt().build();

    assertTrue(JwtUtils.extractRoles(jwt).isEmpty());
  }

  @Test
  void testJwtAuthenticationConverterCombinesScopesAndRoles() {
    Jwt jwt = baseJwt().claim("scope", "openid profile").claim("roles", List.of("ADMIN")).build();

    Authentication authentication = converter.convert(jwt);
    Set<String> authorities =
        authentication.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .collect(Collectors.toSet());

    assertTrue(authorities.contains("SCOPE_openid"));
    assertTrue(authorities.contains("SCOPE_profile"));
    assertTrue(authorities.contains("ROLE_ADMIN"));
  }
}
