package be.zias.smog.data

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Reads the real answers the server tests wrote. Fails when they no longer fit. */
class ApiSamplesTest {
  private inline fun <reified T> sample(name: String): T =
    apiJson.decodeFromString(File("../../api/samples/$name.json").readText())

  @Test
  fun gestures() {
    val catalogue = sample<Catalogue>("gestures")
    assertEquals(sample<Gesture>("gesture"), catalogue.gestures.first())
    val slugs = catalogue.categories.map { it.slug }
    assertTrue(slugs.containsAll(catalogue.gestures.flatMap { it.categories }))
  }

  @Test
  fun gesture() {
    val gesture = sample<Gesture>("gesture")
    assertEquals("aap", gesture.slug)
    assertEquals("Aap", gesture.name)
    assertEquals(listOf("dieren"), gesture.categories)
    assertTrue(gesture.playbackId.isNotEmpty())
  }

  @Test
  fun search() {
    assertEquals("eten", sample<SearchResults>("search").gestures.first().slug)
  }

  @Test
  fun health() {
    assertTrue(sample<Health>("health").ok)
  }

  @Test
  fun notFound() {
    assertEquals("not_found", sample<ApiError>("not-found").code)
  }

  @Test
  fun missingAndUnknownFields() {
    val json = """{"slug":"aap","name":"Aap","playbackId":"video","addedLater":1}"""
    assertEquals(
      Gesture(slug = "aap", name = "Aap", playbackId = "video"),
      apiJson.decodeFromString<Gesture>(json),
    )
  }
}
