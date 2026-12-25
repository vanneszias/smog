package be.zias.smog.lists

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.account.AccountViewModel
import be.zias.smog.account.PullForNews
import be.zias.smog.data.MyList
import be.zias.smog.gestures.Centered
import be.zias.smog.gestures.ErrorMessage
import be.zias.smog.gestures.Loading
import be.zias.smog.gestures.TopBar

@Composable
fun ListsScreen(
  viewModel: AccountViewModel,
  onOpen: (id: String) -> Unit,
  onOpenLesson: (id: String) -> Unit,
  onSignIn: () -> Unit,
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val lists = state.account?.lists?.lists

  Scaffold(topBar = { TopBar(stringResource(R.string.my_lists)) }) { padding ->
    Box(Modifier.padding(padding)) {
      when {
        lists != null ->
          PullForNews(viewModel) {
            Lists(viewModel, lists, state.account?.lessons, onOpen, onOpenLesson)
          }
        !state.ready -> Loading()
        state.account == null -> SignInFirst(onSignIn)
        state.failed ->
          Centered { ErrorMessage(stringResource(R.string.lists_error), viewModel::refresh) }
        else -> Loading()
      }
    }
  }
}

@Composable
private fun SignInFirst(onSignIn: () -> Unit) {
  Centered {
    Column(
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
      Text(stringResource(R.string.lists_need_account), textAlign = TextAlign.Center)
      Button(onSignIn) { Text(stringResource(R.string.sign_in)) }
    }
  }
}

/** Only teachers have [lessons]. */
@Composable
private fun Lists(
  viewModel: AccountViewModel,
  lists: List<MyList>,
  lessons: List<MyList>?,
  onOpen: (id: String) -> Unit,
  onOpenLesson: (id: String) -> Unit,
) {
  var making by rememberSaveable { mutableStateOf(false) }

  LazyColumn(Modifier.fillMaxSize()) {
    item {
      Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Button({ making = true }) { Text(stringResource(R.string.new_list)) }
        if (lists.isEmpty()) Text(stringResource(R.string.no_lists))
      }
    }
    items(lists) { ListRow(it, onOpen) }
    if (lessons != null) {
      item {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
          Text(
            stringResource(R.string.lessons),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleLarge,
          )
          if (lessons.isEmpty()) Text(stringResource(R.string.no_lessons))
        }
      }
      items(lessons) { ListRow(it, onOpenLesson) }
    }
  }

  if (making) {
    ListDialog(viewModel, list = null, onClose = { making = false }) { name, notes ->
      onOpen(createList(name, notes).id)
    }
  }
}

@Composable
private fun ListRow(list: MyList, onOpen: (id: String) -> Unit) {
  val count = list.gestures.size
  ListItem(
    headlineContent = { Text(list.name) },
    Modifier.clickable { onOpen(list.id) },
    supportingContent = { Text(pluralStringResource(R.plurals.count, count, count)) },
  )
}
