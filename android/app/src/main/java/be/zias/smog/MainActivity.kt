package be.zias.smog

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.lifecycle.viewmodel.compose.viewModel
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.SearchViewModel
import be.zias.smog.navigation.SmogNavigation

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    val container = (application as SmogApp).container
    setContent {
      MaterialTheme(if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()) {
        SmogNavigation(
          catalogue = viewModel { CatalogueViewModel(container.catalogue) },
          search = viewModel { SearchViewModel(container.api) },
        )
      }
    }
  }
}
