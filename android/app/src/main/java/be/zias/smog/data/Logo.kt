package be.zias.smog.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Log
import java.io.IOException
import retrofit2.HttpException

// The site takes logos up to 2 MB. This only stops an answer that makes no sense.
private const val MAX_LOGO_BYTES = 5_000_000L
private const val MAX_LOGO_PIXELS = 1024

/** The logo of a sponsor. Null when it does not load, because the name is enough. */
suspend fun SmogApi.logoOrNull(url: String): Bitmap? =
  try {
    logo(url).use { body ->
      val source = body.source()
      if (source.request(MAX_LOGO_BYTES + 1)) null else decodeLogo(source.readByteArray())
    }
  } catch (e: Exception) {
    when (e) {
      // Retrofit throws the last one for an address it cannot read.
      is HttpException,
      is IOException,
      is IllegalArgumentException -> Log.w("Logo", "The logo did not load", e)
      else -> throw e
    }
    null
  }

/** Looks at the size first. A small file can still hold a huge image. */
private fun decodeLogo(bytes: ByteArray): Bitmap? {
  val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
  options.inSampleSize = logoSampleSize(options.outWidth, options.outHeight)
  options.inJustDecodeBounds = false
  return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
}

/** How many times smaller to decode, so no side is longer than 1024 pixels. A power of 2. */
fun logoSampleSize(width: Int, height: Int): Int {
  var size = 1
  while (maxOf(width, height) / size > MAX_LOGO_PIXELS) size *= 2
  return size
}
