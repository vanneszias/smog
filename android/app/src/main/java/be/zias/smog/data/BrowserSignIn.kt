package be.zias.smog.data

import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import kotlin.time.Duration.Companion.minutes
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException

/**
 * Signing in with Google or Apple happens in the browser. Android can stop the app meanwhile, so
 * the verifier is in [file]. It proves that the code we get back is for us: never log it.
 */
class BrowserSignIn(
  private val file: File,
  private val site: String,
  private val now: () -> Long = System::currentTimeMillis,
) {
  @Serializable private data class Started(val verifier: String, val at: Long)

  /** The address to open. Takes the place of an earlier try. */
  @Throws(IOException::class)
  fun start(provider: Provider, locale: String): String {
    val verifier = ByteArray(32).also(SecureRandom()::nextBytes).toBase64Url()
    file.replaceWith(apiJson.encodeToString(Started(verifier, now())).toByteArray())
    return "$site/sign-in/app/${provider.path}?challenge=${challenge(verifier)}&locale=$locale"
  }

  /** Null when nobody started, or too long ago. */
  fun verifier(): String? {
    val started =
      try {
        apiJson.decodeFromString<Started>(file.readText())
      } catch (_: IOException) {
        null
      } catch (_: SerializationException) {
        null
      }
    if (started != null && now() - started.at in 0..MAX_AGE) return started.verifier
    clear()
    return null
  }

  fun clear() {
    file.delete()
  }

  private companion object {
    // The server waits 15 minutes. A bit longer here, so we can still say that it was too late.
    val MAX_AGE = 20.minutes.inWholeMilliseconds
  }
}

enum class Provider(val path: String) {
  Google("google"),
  Apple("apple"),
}

/** PKCE, RFC 7636. */
fun challenge(verifier: String): String =
  MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()).toBase64Url()

private fun ByteArray.toBase64Url() = Base64.getUrlEncoder().withoutPadding().encodeToString(this)
