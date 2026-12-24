package be.zias.smog.data

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Log
import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.security.ProviderException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Keeps one secret text on disk. */
interface Vault {
  /** Null when there is none, or when we cannot read it. */
  fun read(): String?

  fun write(text: String)

  fun clear()
}

/** The key never leaves the Android Keystore. Without it the file is useless. */
class KeystoreVault(private val file: File) : Vault {
  private val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

  override fun read(): String? {
    if (!file.exists()) return null
    return attempt {
      val bytes = file.readBytes()
      val cipher = Cipher.getInstance(CIPHER)
      cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV_SIZE))
      cipher.doFinal(bytes, IV_SIZE, bytes.size - IV_SIZE).decodeToString()
    }
  }

  override fun write(text: String) {
    attempt {
      val cipher = Cipher.getInstance(CIPHER)
      cipher.init(Cipher.ENCRYPT_MODE, key()) // makes a new IV each time
      file.replaceWith(cipher.iv + cipher.doFinal(text.toByteArray()))
    }
  }

  /** The key goes too, so a broken key is gone the next time someone signs in. */
  override fun clear() {
    file.delete()
    attempt { keys.deleteEntry(KEY) }
  }

  private fun key(): SecretKey =
    keys.getKey(KEY, null) as SecretKey?
      ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
        init(
          KeyGenParameterSpec.Builder(
              KEY,
              KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        )
        generateKey()
      }

  private fun <T> attempt(action: () -> T): T? =
    try {
      action()
    } catch (e: Exception) {
      when (e) {
        is IOException,
        is GeneralSecurityException,
        is ProviderException,
        is IllegalArgumentException -> Log.w("Vault", "Failed: ${e.javaClass.simpleName}")
        else -> throw e
      }
      null
    }

  private companion object {
    const val KEY = "account"
    const val CIPHER = "AES/GCM/NoPadding"
    const val IV_SIZE = 12
  }
}
