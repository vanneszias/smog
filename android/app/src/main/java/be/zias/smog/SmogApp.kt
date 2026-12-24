package be.zias.smog

import android.app.Application

class SmogApp : Application() {
  val container by lazy { AppContainer(this) }
}
