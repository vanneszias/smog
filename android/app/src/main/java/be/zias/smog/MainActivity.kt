package be.zias.smog

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.viewmodel.compose.viewModel
import be.zias.smog.account.AccountViewModel
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.LinkedGestureViewModel
import be.zias.smog.gestures.SearchViewModel
import be.zias.smog.lists.SharedListViewModel
import be.zias.smog.navigation.Link
import be.zias.smog.navigation.SmogNavigation
import be.zias.smog.navigation.linkFrom

class MainActivity : ComponentActivity() {
  private var link by mutableStateOf<Link?>(null)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    // When Android brings the app back, the page is already open.
    if (savedInstanceState == null) link = intent.link()
    val container = (application as SmogApp).container
    setContent {
      MaterialTheme(if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()) {
        SmogNavigation(
          catalogue = viewModel { CatalogueViewModel(container.catalogue) },
          search = viewModel { SearchViewModel(container.api) },
          account = viewModel { AccountViewModel(container.account) },
          newLinkedGesture = { LinkedGestureViewModel(container.api, it) },
          newSharedList = { SharedListViewModel(container.api, it) },
          link = link,
          onLinkOpened = { link = null },
        )
      }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    intent.link()?.let { link = it }
  }
}

private fun Intent.link(): Link? = dataString?.let(::linkFrom)
