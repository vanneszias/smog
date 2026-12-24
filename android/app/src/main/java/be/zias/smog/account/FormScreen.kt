package be.zias.smog.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fitInside
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.WindowInsetsRulers
import androidx.compose.ui.unit.dp
import be.zias.smog.gestures.TopBar

/** Scrolls, and ends above the keyboard on screen. */
@Composable
fun FormScreen(title: String, onBack: (() -> Unit)?, content: @Composable ColumnScope.() -> Unit) {
  Scaffold(
    Modifier.fitInside(WindowInsetsRulers.Ime.current),
    topBar = { TopBar(title, onBack) },
  ) { padding ->
    Column(
      Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(padding).padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(16.dp),
      content = content,
    )
  }
}
