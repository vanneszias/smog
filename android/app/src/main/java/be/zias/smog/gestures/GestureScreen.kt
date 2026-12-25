package be.zias.smog.gestures

import android.graphics.Bitmap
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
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
import be.zias.smog.account.AccountViewModel
import be.zias.smog.data.Gesture
import be.zias.smog.lists.AddToListDialog

private const val COURSE_URL = "https://smog.vlaanderen/volg-een-cursus"

/** [opened] is the gesture as it was in the list. The catalogue may have a newer one. */
@Composable
fun GestureScreen(
  opened: Gesture,
  viewModel: CatalogueViewModel,
  account: AccountViewModel,
  showBack: Boolean,
  onBack: () -> Unit,
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val gesture = state.catalogue?.gestures?.find { it.slug == opened.slug } ?: opened
  val categories = state.catalogue?.categories.orEmpty().filter { it.slug in gesture.categories }
  val context = LocalContext.current
  val sponsor = gesture.sponsor
  val newVideo = remember(viewModel, opened.slug) { NewVideo(viewModel) }
  val logo by
    produceState<Bitmap?>(null, sponsor?.logoUrl) {
      value = null
      value = sponsor?.logoUrl?.let { viewModel.logo(it) }
    }

  Scaffold(
    topBar = {
      if (showBack) TopBar(onBack = onBack)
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
        GestureVideo(
          gesture.videoUrl,
          gesture.name,
          findNewUrl = { newVideo.find(gesture) },
          onRetry = newVideo::allowAgain,
          atEnd = sponsor?.let { { SponsorCredit(it.name, logo) } },
        )
        if (sponsor != null) {
          SponsorCredit(sponsor.name, logo)
        } else {
          TextLink(
            stringResource(R.string.sponsor_this),
            "${BuildConfig.SITE_URL}/sponsor?gesture=${gesture.slug}",
          )
        }
        gesture.description?.let { Text(it) }
        if (gesture.keywords.isNotEmpty()) {
          Text(stringResource(R.string.gesture_keywords, gesture.keywords.joinToString()))
        }
        if (categories.isNotEmpty()) {
          Text(stringResource(R.string.gesture_categories, categories.joinToString { it.name }))
        }
        SaveGesture(gesture.slug, account)
        Button({
          context.share(gesture.name, "${BuildConfig.SITE_URL}/gestures/${gesture.slug}")
        }) {
          Text(stringResource(R.string.share))
        }
        CourseTip()
      }
    }
  }
}

/** Lists need an account, so without one there is only the favorite button. */
@Composable
private fun SaveGesture(slug: String, viewModel: AccountViewModel) {
  val mine by viewModel.state.collectAsStateWithLifecycle()
  var adding by rememberSaveable(slug) { mutableStateOf(false) }
  val isFavorite = slug in mine.favorites
  val lists = mine.account?.lists?.lists

  if (mine.ready) {
    Button({ viewModel.act { setFavorite(slug, !isFavorite) } }) {
      Text(stringResource(if (isFavorite) R.string.remove_favorite else R.string.add_favorite))
    }
  }
  if (lists != null) {
    Button({ adding = true }) { Text(stringResource(R.string.add_to_list)) }
    if (adding) AddToListDialog(viewModel, lists, slug, onClose = { adding = false })
  }
}

@Composable
private fun CourseTip() {
  Text(stringResource(R.string.course_tip))
  TextLink(stringResource(R.string.course_link), COURSE_URL)
}

/** Opens in the browser. */
@Composable
private fun TextLink(text: String, url: String) {
  val linkStyle =
    SpanStyle(MaterialTheme.colorScheme.primary, textDecoration = TextDecoration.Underline)
  Text(
    buildAnnotatedString {
      withLink(LinkAnnotation.Url(url, TextLinkStyles(linkStyle))) { append(text) }
    }
  )
}
