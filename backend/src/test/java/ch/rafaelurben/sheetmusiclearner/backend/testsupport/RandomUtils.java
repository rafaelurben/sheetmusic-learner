/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.testsupport;

import java.util.concurrent.ThreadLocalRandom;

public class RandomUtils {
  private RandomUtils() {}

  public static String string(final int minLen, final int maxLen) {
    ThreadLocalRandom random = ThreadLocalRandom.current();
    int length = random.nextInt(minLen, maxLen + 1);
    StringBuilder sb = new StringBuilder(length);
    for (int i = 0; i < length; i++) {
      // Printable ASCII, excluding leading/trailing spaces so generated strings are already trimmed
      int minChar = (i == 0 || i == length - 1) ? 33 : 32;
      char c = (char) random.nextInt(minChar, 127);
      sb.append(c);
    }
    return sb.toString();
  }
}
