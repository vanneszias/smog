package be.zias.smog.gestures

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.data.Catalogue

/** Favorites and lists only hold slugs. The names are in the catalogue. */
@Composable
fun WithCatalogue(
  viewModel: CatalogueViewModel,
  modifier: Modifier = Modifier,
  content: @Composable (Catalogue) -> Unit,
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  Box(modifier) {
    val catalogue = state.catalogue
    when {
      catalogue != null -> content(catalogue)
      state.failed ->
        Centered { ErrorMessage(stringResource(R.string.gestures_error), viewModel::refresh) }
      else -> Loading()
    }
  }
}
