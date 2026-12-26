/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import org.springframework.security.core.Authentication;

/** Service with user-related utilities. */
public interface UserService {

  /**
   * Creates or updates the current user entity from the JWT claims.
   *
   * @return the synchronized user entity
   */
  User syncCurrentUserEntity();

  /**
   * Creates or updates the current user from the JWT claims and returns the DTO.
   *
   * @return the synchronized user DTO
   */
  UserDto syncCurrentUserDto();

  /**
   * Gets the current user entity. Throws {@link
   * ch.rafaelurben.sheetmusiclearner.backend.exceptions.UserNotInitializedException} if the user
   * does not exist yet.
   */
  User getCurrentUserEntity();

  /**
   * Gets the user entity for the specified {@link Authentication}. Throws {@link
   * ch.rafaelurben.sheetmusiclearner.backend.exceptions.UserNotInitializedException} if the user
   * does not exist yet.
   */
  User getUserEntity(Authentication authentication);

  /**
   * Gets the current user DTO. Throws {@link
   * ch.rafaelurben.sheetmusiclearner.backend.exceptions.UserNotInitializedException} if the user
   * does not exist yet.
   */
  UserDto getCurrentUserDto();

  UserDto getUserDtoByEmail(String email);
}
