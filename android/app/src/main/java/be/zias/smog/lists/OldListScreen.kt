package be.zias.smog.lists

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import be.zias.smog.data.Gesture
import be.zias.smog.data.SharedList
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.TopBar
import be.zias.smog.gestures.WithCatalogue

/** A list from the old app that is not in an account yet. */
@Composable
fun OldListScreen(
  list: SharedList,
  catalogue: CatalogueViewModel,
  onOpen: (Gesture) -> Unit,
  onBack: () -> Unit,
) {
  val listState = rememberLazyListState()

  Scaffold(topBar = { TopBar(onBack = onBack) }) { padding ->
    WithCatalogue(catalogue, Modifier.padding(padding)) { all ->
      ReadOnlyList(list, all, listState, onOpen)
    }
  }
}
