package be.zias.smog.navigation

import java.net.URI
import java.net.URISyntaxException

/** Something that opens from outside the app. */
sealed interface Link {
  data class SharedList(val token: String) : Link

  /** The slug, or an id from the old app. Those are on printed QR codes. */
  data class Gesture(val slugOrOldId: String) : Link

  /** Back from Google or Apple. There is no code when it did not work, or when someone stopped. */
  data class SignIn(val code: String?, val cancelled: Boolean = false) : Link
}

/** From https://app.smog.vlaanderen/gestures/aap or smog://gestures/aap. The same for lists. */
fun linkFrom(address: String): Link? {
  val uri =
    try {
      URI(address)
    } catch (_: URISyntaxException) {
      return null
    }
  if (uri.scheme == "smog" && uri.host == "sign-in") return signInFrom(uri)
  // In smog://gestures/aap the word gestures is the host.
  val path = if (uri.scheme == "smog") "${uri.host}${uri.path}" else uri.path.orEmpty()
  val parts = path.trim('/').split('/')
  if (parts.size != 2) return null
  val (place, id) = parts
  return when {
    id.all { it == '.' } -> null // Retrofit does not send these.
    place == "gestures" -> Link.Gesture(id)
    place == "lists" -> Link.SharedList(id)
    else -> null
  }
}

/** From smog://sign-in?code=abc or smog://sign-in?error=cancelled. */
private fun signInFrom(uri: URI): Link.SignIn? {
  val answers =
    uri.query.orEmpty().split('&').associate { it.substringBefore('=') to it.substringAfter('=') }
  val code = answers["code"]
  val error = answers["error"]
  return when {
    error != null -> Link.SignIn(code = null, cancelled = error == "cancelled")
    !code.isNullOrEmpty() -> Link.SignIn(code)
    else -> null
  }
}
