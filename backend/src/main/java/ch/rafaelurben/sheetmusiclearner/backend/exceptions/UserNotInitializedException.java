/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.exceptions;

public class UserNotInitializedException extends RuntimeException {
  public UserNotInitializedException(String message) {
    super(message);
  }
}
