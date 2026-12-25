package be.zias.smog.lists

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.account.AccountViewModel
import be.zias.smog.account.PullForNews
import be.zias.smog.data.Gesture
import be.zias.smog.data.SharedList
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.Centered
import be.zias.smog.gestures.Loading
import be.zias.smog.gestures.Message
import be.zias.smog.gestures.TopBar
import be.zias.smog.gestures.WithCatalogue

/** Teachers change lessons on the web. */
@Composable
fun LessonScreen(
  id: String,
  catalogue: CatalogueViewModel,
  account: AccountViewModel,
  onOpen: (Gesture) -> Unit,
  onBack: () -> Unit,
) {
  val state by account.state.collectAsStateWithLifecycle()
  val lesson = state.lesson(id)
  val listState = rememberLazyListState()

  Scaffold(topBar = { TopBar(onBack = onBack) }) { padding ->
    WithCatalogue(catalogue, Modifier.padding(padding)) { all ->
      when {
        lesson != null ->
          PullForNews(account) {
            val list = SharedList(lesson.name, lesson.notes, lesson.gestures)
            ReadOnlyList(list, all, listState, onOpen)
          }
        state.ready -> Centered { Message(stringResource(R.string.not_found)) }
        else -> Loading()
      }
    }
  }
}
