package be.zias.smog

import android.app.Application
import android.net.http.HttpResponseCache
import android.util.Log
import java.io.IOException

class SmogApp : Application() {
  val container by lazy { AppContainer(this) }

  override fun onCreate() {
    super.onCreate()
    // The player asks for the whole video again in each loop. This gives it the copy it just got.
    try {
      HttpResponseCache.install(cacheDir.resolve("videos"), 50L * 1024 * 1024)
    } catch (e: IOException) {
      Log.w("SmogApp", "Videos load again in each loop", e)
    }
  }
}
