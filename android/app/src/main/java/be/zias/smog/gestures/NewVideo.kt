package be.zias.smog.gestures

import be.zias.smog.data.Gesture

/**
 * For a video that does not load. It may be replaced, and then our copy of the catalogue has an old
 * address. Asks the server only once, until someone taps "try again".
 */
class NewVideo(private val catalogue: CatalogueViewModel) {
  private var asked = false

  /** True when the catalogue now has another address than the one that failed. */
  suspend fun find(failed: Gesture): Boolean {
    if (asked) return false
    asked = true
    val newest = catalogue.newest(failed) ?: return false
    return newest.videoUrl != failed.videoUrl
  }

  fun allowAgain() {
    asked = false
  }
}
