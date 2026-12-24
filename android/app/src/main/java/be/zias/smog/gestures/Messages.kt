package be.zias.smog.gestures

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import be.zias.smog.R
import kotlinx.coroutines.delay

/** Only shows when it takes a while, so a fast answer does not flicker. */
@Composable
fun Loading() {
  var slow by remember { mutableStateOf(false) }
  LaunchedEffect(Unit) {
    delay(500)
    slow = true
  }
  if (slow) {
    val loading = stringResource(R.string.loading)
    Centered { CircularProgressIndicator(Modifier.semantics { contentDescription = loading }) }
  }
}

/** TalkBack reads it out when it appears. */
@Composable
fun Message(text: String) {
  Text(
    text,
    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    textAlign = TextAlign.Center,
  )
}

@Composable
fun ErrorMessage(text: String, onRetry: () -> Unit) {
  Column(
    Modifier.fillMaxWidth(),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(16.dp),
  ) {
    Message(text)
    Button(onClick = onRetry) { Text(stringResource(R.string.retry)) }
  }
}

/** Scrolls, for large text on a small screen. */
@Composable
fun Centered(content: @Composable () -> Unit) {
  Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
    Box(Modifier.verticalScroll(rememberScrollState()).padding(16.dp)) { content() }
  }
}
