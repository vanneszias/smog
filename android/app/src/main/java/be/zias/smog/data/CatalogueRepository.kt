package be.zias.smog.data

import android.graphics.Bitmap
import android.util.Log
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException

/** All gestures and categories. Keeps one file per language, to read offline. */
class CatalogueRepository(
  private val api: SmogApi,
  private val folder: File,
  private val disk: CoroutineDispatcher = Dispatchers.IO,
) {
  /** The copy on disk. Null when there is none, or when it is broken or too old to read. */
  suspend fun saved(locale: String): Catalogue? =
    withContext(disk) {
      try {
        apiJson.decodeFromString<Catalogue>(file(locale).readText())
      } catch (_: IOException) {
        null
      } catch (_: SerializationException) {
        null
      }
    }

  /** The newest from the server, which we also save. Null when that did not work. */
  suspend fun fetch(locale: String): Catalogue? = answerOrNull {
    api.gestures(locale)
  }
    ?.also { save(locale, it) }

  suspend fun logo(url: String): Bitmap? = withContext(disk) { api.logoOrNull(url) }

  private suspend fun save(locale: String, catalogue: Catalogue) =
    withContext(disk) {
      try {
        file(locale).replaceWith(apiJson.encodeToString(catalogue).toByteArray())
      } catch (e: IOException) {
        Log.w("CatalogueRepository", "Could not save the gestures", e)
      }
    }

  private fun file(locale: String) = File(folder, "gestures-$locale.json")
}
