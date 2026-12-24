package be.zias.smog.gestures

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.BuildConfig
import be.zias.smog.R
import be.zias.smog.data.Gesture

private const val COURSE_URL = "https://smog.vlaanderen/volg-een-cursus"

/** [opened] is the gesture as it was in the list. The catalogue may have a newer one. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GestureScreen(
  opened: Gesture,
  viewModel: CatalogueViewModel,
  showBack: Boolean,
  onBack: () -> Unit,
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val gesture = state.catalogue?.gestures?.find { it.slug == opened.slug } ?: opened
  val categories = state.catalogue?.categories.orEmpty().filter { it.slug in gesture.categories }
  val context = LocalContext.current

  Scaffold(
    topBar = {
      if (showBack) {
        TopAppBar(
          title = {},
          navigationIcon = {
            IconButton(onBack) {
              Icon(painterResource(R.drawable.ic_back), stringResource(R.string.back))
            }
          },
        )
      }
    }
  ) { padding ->
    // Focusable, so Page Up and Page Down scroll on a keyboard.
    Box(
      Modifier.fillMaxSize()
        .verticalScroll(rememberScrollState())
        .focusable()
        .padding(padding)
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
        GestureVideo(gesture.playbackId, gesture.name)
        gesture.description?.let { Text(it) }
        if (gesture.keywords.isNotEmpty()) {
          Text(stringResource(R.string.gesture_keywords, gesture.keywords.joinToString()))
        }
        if (categories.isNotEmpty()) {
          Text(stringResource(R.string.gesture_categories, categories.joinToString { it.name }))
        }
        Button({ context.share(gesture) }) { Text(stringResource(R.string.share)) }
        CourseTip()
      }
    }
  }
}

@Composable
private fun CourseTip() {
  val linkStyle =
    SpanStyle(MaterialTheme.colorScheme.primary, textDecoration = TextDecoration.Underline)
  Text(stringResource(R.string.course_tip))
  Text(
    buildAnnotatedString {
      withLink(LinkAnnotation.Url(COURSE_URL, TextLinkStyles(linkStyle))) {
        append(stringResource(R.string.course_link))
      }
    }
  )
}

private fun Context.share(gesture: Gesture) {
  val send =
    Intent(Intent.ACTION_SEND)
      .setType("text/plain")
      .putExtra(Intent.EXTRA_TITLE, gesture.name)
      .putExtra(Intent.EXTRA_TEXT, "${BuildConfig.SITE_URL}/gestures/${gesture.slug}")
  startActivity(Intent.createChooser(send, null))
}
