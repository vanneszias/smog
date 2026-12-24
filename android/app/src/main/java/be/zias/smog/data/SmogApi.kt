package be.zias.smog.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import retrofit2.HttpException
import retrofit2.http.GET
import retrofit2.http.Path
import retrofit2.http.Query

interface SmogApi {
  @GET("api/health") suspend fun health(): Health

  @GET("api/gestures/{slug}")
  suspend fun gesture(@Path("slug") slug: String, @Query("locale") locale: String): Gesture
}

/** The server may add fields later. Old apps must keep working. */
val apiJson = Json { ignoreUnknownKeys = true }

@Serializable data class Health(val ok: Boolean)

/** The server leaves out empty fields, so everything optional has a default. */
@Serializable
data class Gesture(
  val slug: String,
  val name: String,
  val description: String? = null,
  val keywords: List<String> = emptyList(),
  val playbackId: String? = null,
)

@Serializable data class ApiError(val code: String, val message: String? = null)

/** Null when the answer did not come from our API, like an HTML error page. */
fun HttpException.apiError(): ApiError? =
  try {
    response()?.errorBody()?.string()?.let { apiJson.decodeFromString<ApiError>(it) }
  } catch (_: SerializationException) {
    null
  }
