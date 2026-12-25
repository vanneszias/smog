package be.zias.smog.lists

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.account.problemText
import be.zias.smog.data.Catalogue
import be.zias.smog.data.Gesture
import be.zias.smog.data.SharedList
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.Centered
import be.zias.smog.gestures.ErrorMessage
import be.zias.smog.gestures.GestureList
import be.zias.smog.gestures.Loading
import be.zias.smog.gestures.Message
import be.zias.smog.gestures.TopBar
import be.zias.smog.gestures.WithCatalogue

@Composable
fun SharedListScreen(
  viewModel: SharedListViewModel,
  catalogue: CatalogueViewModel,
  onOpen: (Gesture) -> Unit,
  onBack: () -> Unit,
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val listState = rememberLazyListState()
  LaunchedEffect(viewModel) { viewModel.load() }

  Scaffold(topBar = { TopBar(onBack = onBack) }) { padding ->
    WithCatalogue(catalogue, Modifier.padding(padding)) { all ->
      val list = state.list
      val problem = state.problem
      when {
        list != null -> ReadOnlyList(list, all, listState, onOpen)
        // Trying again does not bring it back.
        problem == "not_found" -> Centered { Message(stringResource(R.string.not_found)) }
        problem != null ->
          Centered { ErrorMessage(stringResource(problemText(problem)), viewModel::load) }
        else -> Loading()
      }
    }
  }
}

/** Also for a lesson. */
@Composable
fun ReadOnlyList(
  list: SharedList,
  all: Catalogue,
  listState: LazyListState,
  onOpen: (Gesture) -> Unit,
) {
  val gestures = all.pick(list.gestures)
  GestureList(gestures, listState, onOpen) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
      ListTitle(list.name, list.notes)
      if (gestures.isEmpty()) Text(stringResource(R.string.empty_list))
    }
  }
}
