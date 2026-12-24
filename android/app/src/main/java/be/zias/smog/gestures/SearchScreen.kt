package be.zias.smog.gestures

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fitInside
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SearchBarDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.WindowInsetsRulers
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.data.Gesture

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchScreen(viewModel: SearchViewModel, onOpen: (Gesture) -> Unit) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val locale = stringResource(R.string.content_locale)
  val keyboard = LocalSoftwareKeyboardController.current
  var words by rememberSaveable { mutableStateOf("") }
  LaunchedEffect(viewModel, words, locale) { viewModel.type(words, locale) }

  // The results end above the keyboard on screen.
  Scaffold(Modifier.fitInside(WindowInsetsRulers.Ime.current)) { padding ->
    Column(Modifier.padding(padding)) {
      SearchBarDefaults.InputField(
        query = words,
        onQueryChange = { words = it },
        onSearch = {
          viewModel.searchNow()
          keyboard?.hide()
        },
        // The results are on the screen itself, so the field never opens.
        expanded = false,
        onExpandedChange = {},
        Modifier.fillMaxWidth().padding(16.dp),
        placeholder = { Text(stringResource(R.string.search_label)) },
        leadingIcon = { Icon(painterResource(R.drawable.ic_search), contentDescription = null) },
      )
      when (val current = state) {
        SearchState.Start -> Centered { Text(stringResource(R.string.search_start)) }
        SearchState.Loading -> Loading()
        SearchState.Failed ->
          Centered { ErrorMessage(stringResource(R.string.gestures_error), viewModel::searchNow) }
        is SearchState.Found -> Results(current.gestures, onOpen)
      }
    }
  }
}

@Composable
private fun Results(gestures: List<Gesture>, onOpen: (Gesture) -> Unit) {
  // New results start at the top.
  val listState = rememberSaveable(gestures, saver = LazyListState.Saver) { LazyListState() }
  if (gestures.isEmpty()) {
    Centered { Message(stringResource(R.string.search_nothing)) }
  } else {
    GestureList(gestures, listState, onOpen)
  }
}
