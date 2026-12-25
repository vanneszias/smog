package be.zias.smog

import android.content.Context
import be.zias.smog.data.AccountRepository
import be.zias.smog.data.BrowserSignIn
import be.zias.smog.data.CatalogueRepository
import be.zias.smog.data.KeystoreVault
import be.zias.smog.data.OldDatabase
import be.zias.smog.data.SmogApi
import be.zias.smog.data.apiJson
import okhttp3.MediaType.Companion.toMediaType
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import retrofit2.create

/** Everything the app shares, wired by hand. */
class AppContainer(context: Context) {
  val api: SmogApi by lazy {
    Retrofit.Builder()
      .baseUrl(BuildConfig.API_URL)
      .addConverterFactory(apiJson.asConverterFactory("application/json".toMediaType()))
      .build()
      .create()
  }
  val catalogue by lazy { CatalogueRepository(api, context.filesDir) }
  val account by lazy {
    // Android never puts noBackupFilesDir in a backup or on a new phone.
    val vault = KeystoreVault(context.noBackupFilesDir.resolve("account"))
    AccountRepository(
      api,
      vault,
      guestFile = context.filesDir.resolve("favorites.json"),
      oldListsFile = context.filesDir.resolve("old-lists.json"),
      oldApp = OldDatabase(context.getDatabasePath("RKStorage")),
      browser = BrowserSignIn(context.noBackupFilesDir.resolve("sign-in"), BuildConfig.SITE_URL),
    )
  }
}
