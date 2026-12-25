package be.zias.smog.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LinkTest {
  private val site = "https://app.smog.vlaanderen"

  @Test
  fun gestures() {
    assertEquals(Link.Gesture("aap"), linkFrom("$site/gestures/aap"))
    assertEquals(Link.Gesture("j57abc123"), linkFrom("$site/gestures/j57abc123/?utm_source=qr"))
    assertEquals(Link.Gesture("aap"), linkFrom("smog://gestures/aap"))
  }

  @Test
  fun lists() {
    assertEquals(Link.SharedList("abc"), linkFrom("$site/lists/abc"))
    assertEquals(Link.SharedList("abc"), linkFrom("smog://lists/abc"))
  }

  @Test
  fun signIn() {
    assertEquals(Link.SignIn("a-b_c"), linkFrom("smog://sign-in?code=a-b_c"))
    assertEquals(Link.SignIn(null, cancelled = true), linkFrom("smog://sign-in?error=cancelled"))
    assertEquals(Link.SignIn(null), linkFrom("smog://sign-in?error=failed"))
    for (address in listOf("smog://sign-in", "smog://sign-in?code=", "$site/sign-in?code=abc")) {
      assertNull(address, linkFrom(address))
    }
  }

  @Test
  fun otherAddressesOpenNothing() {
    val addresses =
      listOf(site, "$site/gestures/", "$site/sponsor/aap", "$site/gestures/a/b", "smog://lists") +
        listOf("$site/gestures/..", "$site/gestures/%2e%2e", "$site/gestures/a b", "smog:", "")
    for (address in addresses) assertNull(address, linkFrom(address))
  }
}
