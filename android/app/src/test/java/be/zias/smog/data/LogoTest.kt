package be.zias.smog.data

import be.zias.smog.FakeApi
import kotlinx.coroutines.test.runTest
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class LogoTest {
  private val api = FakeApi()

  @Test
  fun noLogoIsNoProblem() = runTest {
    assertNull(api.logoOrNull("offline"))
    api.onLogo = { throw HttpException(Response.error<Any>(404, "".toResponseBody())) }
    assertNull(api.logoOrNull("gone"))
    api.onLogo = { throw IllegalArgumentException("Malformed URL") }
    assertNull(api.logoOrNull("https://"))
    api.onLogo = { ByteArray(5_000_001).toResponseBody() }
    assertNull(api.logoOrNull("too big"))
  }

  @Test
  fun decodesBigImagesSmaller() {
    assertEquals(1, logoSampleSize(300, 100))
    assertEquals(1, logoSampleSize(1024, 1024))
    assertEquals(4, logoSampleSize(100, 4000))
    assertEquals(32, logoSampleSize(20_000, 20_000))
  }
}
