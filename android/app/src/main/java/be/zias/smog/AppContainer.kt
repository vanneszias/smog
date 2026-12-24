package be.zias.smog

import be.zias.smog.data.SmogApi
import be.zias.smog.data.apiJson
import okhttp3.MediaType.Companion.toMediaType
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import retrofit2.create

/** Everything the app shares, wired by hand. */
class AppContainer {
  val api: SmogApi by lazy {
    Retrofit.Builder()
      .baseUrl(BuildConfig.API_URL)
      .addConverterFactory(apiJson.asConverterFactory("application/json".toMediaType()))
      .build()
      .create()
  }
}
