package be.zias.smog.lists

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import be.zias.smog.data.Catalogue
import be.zias.smog.data.MyList
import be.zias.smog.data.SharedList
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.Centered
import be.zias.smog.gestures.ErrorMessage
import be.zias.smog.gestures.Loading
import be.zias.smog.gestures.TopBar

@Composable
fun ListsScreen(
  viewModel: AccountViewModel,
  catalogue: CatalogueViewModel,
  onOpen: (id: String) -> Unit,
  onOpenLesson: (id: String) -> Unit,
  onOpenOld: (SharedList) -> Unit,
  onSignIn: () -> Unit,
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val lists = state.account?.lists?.lists
  val old = state.oldLists.orEmpty()
  val all = catalogue.state.collectAsStateWithLifecycle().value.catalogue

  Scaffold(topBar = { TopBar(stringResource(R.string.my_lists)) }) { padding ->
    Box(Modifier.padding(padding)) {
      when {
        lists != null ->
          PullForNews(viewModel) {
            Lists(
              viewModel,
              all,
              lists,
              old,
              state.account?.lessons,
              onOpen,
              onOpenOld,
              onOpenLesson,
            )
          }
        !state.ready -> Loading()
        state.account == null ->
          if (old.isEmpty()) SignInFirst(onSignIn)
          else
            LazyColumn(Modifier.fillMaxSize()) {
              oldLists(all, old, onOpenOld) {
                Text(stringResource(R.string.old_lists))
                Button(onSignIn) { Text(stringResource(R.string.sign_in)) }
              }
            }
        state.failed ->
          if (old.isEmpty())
            Centered { ErrorMessage(stringResource(R.string.lists_error), viewModel::refresh) }
          else
            LazyColumn(Modifier.fillMaxSize()) {
              oldLists(all, old, onOpenOld) {
                ErrorMessage(stringResource(R.string.lists_error), viewModel::refresh)
                Text(stringResource(R.string.old_lists_wait))
              }
            }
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

/** From the old app, and not in an account yet. You can only read them. */
private fun LazyListScope.oldLists(
  all: Catalogue?,
  lists: List<SharedList>,
  onOpen: (SharedList) -> Unit,
  header: @Composable () -> Unit,
) {
  item {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) { header() }
  }
  items(lists) { ListRow(it.name, it.gestures, all) { onOpen(it) } }
}

/** Only teachers have [lessons]. */
@Composable
private fun Lists(
  viewModel: AccountViewModel,
  all: Catalogue?,
  lists: List<MyList>,
  old: List<SharedList>,
  lessons: List<MyList>?,
  onOpen: (id: String) -> Unit,
  onOpenOld: (SharedList) -> Unit,
  onOpenLesson: (id: String) -> Unit,
) {
  var making by rememberSaveable { mutableStateOf(false) }

  LazyColumn(Modifier.fillMaxSize()) {
    item {
      Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Button({ making = true }) { Text(stringResource(R.string.new_list)) }
        if (lists.isEmpty() && old.isEmpty()) Text(stringResource(R.string.no_lists))
      }
    }
    items(lists) { ListRow(it.name, it.gestures, all) { onOpen(it.id) } }
    if (old.isNotEmpty()) {
      oldLists(all, old, onOpenOld) { Text(stringResource(R.string.old_lists_wait)) }
    }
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
      items(lessons) { ListRow(it.name, it.gestures, all) { onOpenLesson(it.id) } }
    }
  }

  if (making) {
    ListDialog(viewModel, list = null, onClose = { making = false }) { name, notes ->
      onOpen(createList(name, notes).id)
    }
  }
}

/** Counts only what the list page shows. A gesture can be hidden for a while. */
@Composable
private fun ListRow(name: String, slugs: List<String>, all: Catalogue?, onOpen: () -> Unit) {
  val count = remember(slugs, all) { all?.pick(slugs)?.size }
  ListItem(
    headlineContent = { Text(name) },
    Modifier.clickable(onClick = onOpen),
    supportingContent = count?.let { { Text(pluralStringResource(R.plurals.count, it, it)) } },
  )
}
