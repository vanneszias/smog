package be.zias.smog.account

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.core.net.toUri

/**
 * Opens a Custom Tab: the browser, on top of our app. It is a normal link with one extra, so we
 * need no library. A browser that does not know the extra just opens the page. False without a
 * browser.
 */
fun Context.openTab(address: String): Boolean =
  try {
    val extra = Bundle().apply { putBinder("android.support.customtabs.extra.SESSION", null) }
    startActivity(Intent(Intent.ACTION_VIEW, address.toUri()).putExtras(extra))
    true
  } catch (_: ActivityNotFoundException) {
    false
  }
