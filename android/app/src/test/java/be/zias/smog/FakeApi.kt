package be.zias.smog

import be.zias.smog.data.Catalogue
import be.zias.smog.data.Category
import be.zias.smog.data.Gesture
import be.zias.smog.data.SearchResults
import be.zias.smog.data.SmogApi
import java.io.IOException

val aap = Gesture("aap", "Aap", categories = listOf("dieren"), playbackId = "video")
val catalogue = Catalogue(listOf(aap), listOf(Category("dieren", "dieren")))

/** Offline until a test says what to answer. */
class FakeApi : SmogApi {
  var onGestures: () -> Catalogue = { throw IOException("offline") }
  var onSearch: suspend (String) -> SearchResults = { throw IOException("offline") }
  val calls = mutableListOf<String>()

  override suspend fun gestures(locale: String): Catalogue {
    calls += locale
    return onGestures()
  }

  override suspend fun search(words: String, locale: String): SearchResults {
    calls += words
    return onSearch(words)
  }
}
