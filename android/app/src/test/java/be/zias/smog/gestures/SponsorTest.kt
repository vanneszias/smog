package be.zias.smog.gestures

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SponsorTest {
  @Test
  fun showsInTheLastFourSeconds() {
    assertFalse(isAtEnd(position = 0, duration = 10_000))
    assertFalse(isAtEnd(position = 5_999, duration = 10_000))
    assertTrue(isAtEnd(position = 6_000, duration = 10_000))
    assertTrue(isAtEnd(position = 10_000, duration = 10_000))
  }

  @Test
  fun showsInTheLastHalfOfAShortVideo() {
    assertFalse(isAtEnd(position = 1_499, duration = 3_000))
    assertTrue(isAtEnd(position = 1_500, duration = 3_000))
  }

  @Test
  fun waitsForTheDuration() {
    // What the player says when it does not know, C.TIME_UNSET.
    assertFalse(isAtEnd(position = 0, duration = Long.MIN_VALUE + 1))
    assertFalse(isAtEnd(position = 0, duration = 0))
  }
}
