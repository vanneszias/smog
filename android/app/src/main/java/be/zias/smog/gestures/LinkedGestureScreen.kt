package be.zias.smog.gestures

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.account.AccountViewModel
import be.zias.smog.account.problemText

/** Opens from a link. A gesture in the catalogue needs no internet. */
@Composable
fun LinkedGestureScreen(
  slugOrOldId: String,
  viewModel: LinkedGestureViewModel,
  catalogue: CatalogueViewModel,
  account: AccountViewModel,
  showBack: Boolean,
  onBack: () -> Unit,
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val all = catalogue.state.collectAsStateWithLifecycle().value.catalogue
  val known = all?.gestures?.find { it.slug == slugOrOldId }
  val gesture = known ?: state.gesture
  val problem = state.problem
  val locale = stringResource(R.string.content_locale)
  LaunchedEffect(viewModel, locale, known == null) { if (known == null) viewModel.load(locale) }

  if (gesture != null) {
    GestureScreen(gesture, catalogue, account, showBack, onBack)
    return
  }
  Scaffold(
    topBar = {
      if (showBack) TopBar(onBack = onBack)
    }
  ) { padding ->
    Box(Modifier.padding(padding)) {
      when (problem) {
        null -> Loading()
        // Trying again does not bring it back.
        "not_found" -> Centered { Message(stringResource(R.string.not_found)) }
        else ->
          Centered {
            ErrorMessage(stringResource(problemText(problem)), onRetry = { viewModel.load(locale) })
          }
      }
    }
  }
}
