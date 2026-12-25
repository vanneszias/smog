package be.zias.smog.data

import android.util.Log
import java.io.IOException
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import okhttp3.ResponseBody
import retrofit2.HttpException
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming
import retrofit2.http.Url

interface SmogApi {
  @GET("api/gestures") suspend fun gestures(@Query("locale") locale: String): Catalogue

  /** By its slug, or by its id from the old app. */
  @GET("api/gestures/{slug}")
  suspend fun gesture(@Path("slug") slugOrOldId: String, @Query("locale") locale: String): Gesture

  @GET("api/search")
  suspend fun search(@Query("q") words: String, @Query("locale") locale: String): SearchResults

  @GET("api/shared-lists/{token}") suspend fun sharedList(@Path("token") token: String): SharedList

  /** The image itself, from the address in [Sponsor]. */
  @Streaming @GET suspend fun logo(@Url url: String): ResponseBody

  @POST("api/sign-in/code") suspend fun sendCode(@Body request: CodeRequest)

  @POST("api/sign-in") suspend fun signIn(@Body request: SignInRequest): SignedIn

  /** What someone without an account saved in the old app. */
  @POST("api/guest") suspend fun oldGuest(@Body guest: OldGuest): OldFavorites

  /** After Google or Apple, with the code that the browser gave us. */
  @POST("api/sign-in/app") suspend fun signInFromBrowser(@Body request: BrowserCode): SignedIn

  // The calls below need an account. Each one gets the token by hand, so it goes nowhere else.

  @POST("api/sign-out") suspend fun signOut(@Header("Authorization") bearer: String)

  @GET("api/me") suspend fun me(@Header("Authorization") bearer: String): User

  @PATCH("api/me")
  suspend fun updateMe(
    @Header("Authorization") bearer: String,
    @Body changes: AccountChanges,
  ): User

  @DELETE("api/me") suspend fun deleteMe(@Header("Authorization") bearer: String)

  @POST("api/favorites")
  suspend fun addFavorites(@Header("Authorization") bearer: String, @Body favorites: NewFavorites)

  @DELETE("api/favorites/{slug}")
  suspend fun removeFavorite(@Header("Authorization") bearer: String, @Path("slug") slug: String)

  /** Only for teachers. The server refuses everyone else. */
  @GET("api/lessons") suspend fun lessons(@Header("Authorization") bearer: String): Lessons

  @GET("api/lists") suspend fun lists(@Header("Authorization") bearer: String): Lists

  /** Copies the lists from the old app into the account. Doing it twice is fine. */
  @POST("api/guest/lists")
  suspend fun joinOldLists(@Header("Authorization") bearer: String, @Body guest: OldGuest)

  @POST("api/lists")
  suspend fun createList(@Header("Authorization") bearer: String, @Body list: ListChanges): MyList

  @PATCH("api/lists/{id}")
  suspend fun updateList(
    @Header("Authorization") bearer: String,
    @Path("id") id: String,
    @Body changes: ListChanges,
  ): MyList

  @DELETE("api/lists/{id}")
  suspend fun deleteList(@Header("Authorization") bearer: String, @Path("id") id: String)

  @PUT("api/lists/{id}/gestures/{slug}")
  suspend fun addToList(
    @Header("Authorization") bearer: String,
    @Path("id") id: String,
    @Path("slug") slug: String,
  ): MyList

  @DELETE("api/lists/{id}/gestures/{slug}")
  suspend fun removeFromList(
    @Header("Authorization") bearer: String,
    @Path("id") id: String,
    @Path("slug") slug: String,
  ): MyList

  @POST("api/lists/{id}/share")
  suspend fun shareList(@Header("Authorization") bearer: String, @Path("id") id: String): MyList

  @DELETE("api/lists/{id}/share")
  suspend fun stopSharing(@Header("Authorization") bearer: String, @Path("id") id: String): MyList
}

/** The server may add fields later. Old apps must keep working. */
val apiJson = Json { ignoreUnknownKeys = true }

@Serializable
data class Catalogue(val gestures: List<Gesture>, val categories: List<Category>) {
  /** In the order of the slugs. Skips a gesture we do not know. */
  fun pick(slugs: List<String>): List<Gesture> {
    val bySlug = gestures.associateBy { it.slug }
    return slugs.distinct().mapNotNull(bySlug::get)
  }
}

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
  /** The whole address of one MP4. Another video gets another address. */
  val videoUrl: String,
  val sponsor: Sponsor? = null,
)

@Serializable data class Sponsor(val name: String, val logoUrl: String? = null)

@Serializable data class Health(val ok: Boolean)

@Serializable data class ApiError(val code: String, val message: String)

@Serializable data class CodeRequest(val email: String, val locale: String)

@Serializable data class SignInRequest(val email: String, val code: String, val locale: String)

@Serializable data class BrowserCode(val code: String, val verifier: String)

@Serializable data class SignedIn(val token: String, val user: User)

/** A role we do not know counts as a normal user. */
@Serializable
data class User(
  val email: String,
  val name: String? = null,
  val locale: String,
  val role: String = "user",
) {
  val isTeacher: Boolean
    get() = role == "teacher" || role == "admin"
}

/** An empty name removes it. */
@Serializable data class AccountChanges(val name: String, val locale: String)

/** Favorites are slugs, newest first. */
@Serializable data class Lists(val favorites: List<String>, val lists: List<MyList>)

/** Gestures are slugs, in order. */
@Serializable
data class MyList(
  val id: String,
  val name: String,
  val notes: String? = null,
  val gestures: List<String>,
  val shareUrl: String? = null,
  val updatedAt: String,
)

/** A lesson is a list that every teacher can see. */
@Serializable data class Lessons(val lessons: List<MyList>)

@Serializable
data class SharedList(val name: String, val notes: String? = null, val gestures: List<String>)

@Serializable data class OldGuest(val guestId: String)

/** Favorites are slugs, newest first. Both are empty when the server does not know the guest. */
@Serializable data class OldFavorites(val favorites: List<String>, val lists: List<SharedList>)

@Serializable data class NewFavorites(val gestures: List<String>)

/** What is null stays the same, because we do not send it. */
@Serializable
data class ListChanges(
  val name: String? = null,
  val notes: String? = null,
  val gestures: List<String>? = null,
)

/** The call did not work. [code] comes from the server, or is one of ours below. */
class Refused(val code: String) : Exception(code)

const val OFFLINE = "offline"
const val FAILED = "failed"
const val SIGNED_OUT = "signed_out"

/** Throws [Refused] when there is no internet, or no good answer. */
suspend fun <T> ask(call: suspend () -> T): T =
  try {
    call()
  } catch (e: Exception) {
    val code =
      when (e) {
        is HttpException -> e.errorCode()
        is IOException -> OFFLINE
        is SerializationException -> FAILED
        else -> throw e
      }
    // Not the error itself: its text can hold a piece of the answer, and so the token.
    Log.w("SmogApi", "The call failed: $code, ${e.javaClass.simpleName}")
    throw Refused(code)
  }

private fun HttpException.errorCode(): String =
  try {
    apiJson.decodeFromString<ApiError>(response()?.errorBody()?.string().orEmpty()).code
  } catch (_: SerializationException) {
    FAILED
  }

suspend fun <T : Any> answerOrNull(call: suspend () -> T): T? =
  try {
    ask(call)
  } catch (_: Refused) {
    null
  }
