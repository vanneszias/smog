package be.zias.smog.favorites

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Button
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.account.AccountViewModel
import be.zias.smog.account.PullForNews
import be.zias.smog.data.Gesture
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.GestureList
import be.zias.smog.gestures.Loading
import be.zias.smog.gestures.TopBar
import be.zias.smog.gestures.WithCatalogue

@Composable
fun FavoritesScreen(
  catalogue: CatalogueViewModel,
  account: AccountViewModel,
  onOpen: (Gesture) -> Unit,
  onSignIn: () -> Unit,
) {
  val state by account.state.collectAsStateWithLifecycle()
  val listState = rememberLazyListState()

  Scaffold(topBar = { TopBar(stringResource(R.string.favorites)) }) { padding ->
    WithCatalogue(catalogue, Modifier.padding(padding)) { all ->
      val gestures = all.pick(state.favorites)
      when {
        !state.ready -> Loading()
        state.account == null ->
          Favorites(gestures, listState, onOpen) {
            Text(stringResource(R.string.guest_favorites))
            Button(onSignIn) { Text(stringResource(R.string.sign_in)) }
          }
        else -> PullForNews(account) { Favorites(gestures, listState, onOpen) }
      }
    }
  }
}

@Composable
private fun Favorites(
  gestures: List<Gesture>,
  listState: LazyListState,
  onOpen: (Gesture) -> Unit,
  header: @Composable () -> Unit = {},
) {
  GestureList(gestures, listState, onOpen) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
      header()
      if (gestures.isEmpty()) Text(stringResource(R.string.no_favorites))
    }
  }
}
