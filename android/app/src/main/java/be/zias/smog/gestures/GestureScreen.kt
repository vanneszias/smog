package be.zias.smog.gestures

import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.data.Gesture

@Composable
fun GestureScreen(viewModel: GestureViewModel) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val locale = stringResource(R.string.content_locale)
  LaunchedEffect(viewModel, locale) { viewModel.show(locale) }

  when (val current = state) {
    GestureState.Loading -> {
      val loading = stringResource(R.string.loading)
      Centered {
        CircularProgressIndicator(Modifier.semantics { contentDescription = loading })
      }
    }
    GestureState.NotFound -> Centered { Text(stringResource(R.string.gesture_not_found)) }
    GestureState.Failed ->
      Centered { ErrorMessage(stringResource(R.string.gesture_error), viewModel::retry) }
    is GestureState.Loaded -> GestureDetail(current.gesture)
  }
}

@Composable
private fun GestureDetail(gesture: Gesture) {
  // Focusable, so Page Up and Page Down scroll on a keyboard.
  Box(
    Modifier.fillMaxSize()
      .verticalScroll(rememberScrollState())
      .focusable()
      .safeDrawingPadding()
      .padding(16.dp),
    contentAlignment = Alignment.TopCenter,
  ) {
    Column(
      Modifier.widthIn(max = 640.dp).fillMaxWidth(),
      verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
      Text(
        gesture.name,
        Modifier.semantics { heading() },
        style = MaterialTheme.typography.headlineMedium,
      )
      gesture.playbackId?.let { GestureVideo(it, gesture.name) }
      gesture.description?.let { Text(it) }
      if (gesture.keywords.isNotEmpty()) {
        Text(
          stringResource(R.string.gesture_keywords, gesture.keywords.joinToString()),
          style = MaterialTheme.typography.bodyMedium,
        )
      }
    }
  }
}

@Composable
private fun Centered(content: @Composable () -> Unit) {
  Box(
    Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp),
    contentAlignment = Alignment.Center,
  ) {
    content()
  }
}

@Composable
fun ErrorMessage(message: String, onRetry: () -> Unit) {
  Column(
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(16.dp),
  ) {
    Text(message)
    Button(onClick = onRetry) { Text(stringResource(R.string.retry)) }
  }
}
