package be.zias.smog.gestures

import android.content.Context
import android.content.Intent

fun Context.share(title: String, link: String) {
  val send =
    Intent(Intent.ACTION_SEND)
      .setType("text/plain")
      .putExtra(Intent.EXTRA_TITLE, title)
      .putExtra(Intent.EXTRA_TEXT, link)
  startActivity(Intent.createChooser(send, null))
}
