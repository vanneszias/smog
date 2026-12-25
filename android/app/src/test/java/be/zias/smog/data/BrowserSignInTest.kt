package be.zias.smog.data

import org.junit.Assert.assertEquals
import org.junit.Test

class BrowserSignInTest {
  /** The example in RFC 7636, appendix B. */
  @Test
  fun challengeFromVerifier() {
    assertEquals(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
      challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    )
  }
}
