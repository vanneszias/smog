package be.zias.smog.data

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Reads the real answers the server tests wrote. Fails when they no longer fit. */
class ApiSamplesTest {
  private fun sample(name: String): String = File("../../api/samples/$name.json").readText()

  @Test
  fun health() {
    assertTrue(apiJson.decodeFromString<Health>(sample("health")).ok)
  }

  @Test
  fun gesture() {
    val gesture = apiJson.decodeFromString<Gesture>(sample("gesture"))
    assertEquals("hallo", gesture.slug)
    assertEquals("Hallo", gesture.name)
    assertTrue(!gesture.playbackId.isNullOrEmpty())
  }

  @Test
  fun notFound() {
    assertEquals("not_found", apiJson.decodeFromString<ApiError>(sample("not-found")).code)
  }

  @Test
  fun missingAndUnknownFields() {
    val gesture =
      apiJson.decodeFromString<Gesture>("""{"slug":"hallo","name":"Hallo","addedLater":1}""")
    assertEquals(Gesture(slug = "hallo", name = "Hallo"), gesture)
  }
}
