package be.zias.smog.data

import android.util.Log
import java.io.IOException
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import retrofit2.HttpException
import retrofit2.http.GET
import retrofit2.http.Query

interface SmogApi {
  @GET("api/gestures") suspend fun gestures(@Query("locale") locale: String): Catalogue

  @GET("api/search")
  suspend fun search(@Query("q") words: String, @Query("locale") locale: String): SearchResults
}

/** The server may add fields later. Old apps must keep working. */
val apiJson = Json { ignoreUnknownKeys = true }

@Serializable data class Catalogue(val gestures: List<Gesture>, val categories: List<Category>)

@Serializable data class SearchResults(val gestures: List<Gesture>)

@Serializable data class Category(val slug: String, val name: String)

/** The server leaves out empty fields, so everything optional has a default. */
@Serializable
data class Gesture(
  val slug: String,
  val name: String,
  val description: String? = null,
  val keywords: List<String> = emptyList(),
  /** Slugs. The names are in the catalogue. */
  val categories: List<String> = emptyList(),
  val playbackId: String,
)

@Serializable data class Health(val ok: Boolean)

@Serializable data class ApiError(val code: String, val message: String)

/** Null when there is no internet, or no good answer. */
suspend fun <T : Any> answerOrNull(call: suspend () -> T): T? =
  try {
    call()
  } catch (e: Exception) {
    if (e !is IOException && e !is HttpException && e !is SerializationException) throw e
    Log.w("SmogApi", "The call failed", e)
    null
  }
