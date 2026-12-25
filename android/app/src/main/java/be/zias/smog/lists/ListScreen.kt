package be.zias.smog.lists

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.account.AccountViewModel
import be.zias.smog.account.ActionDialog
import be.zias.smog.account.PullForNews
import be.zias.smog.data.Gesture
import be.zias.smog.data.MyList
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.Centered
import be.zias.smog.gestures.Loading
import be.zias.smog.gestures.Message
import be.zias.smog.gestures.TopBar
import be.zias.smog.gestures.WithCatalogue
import be.zias.smog.gestures.share

@Composable
fun ListScreen(
  id: String,
  catalogue: CatalogueViewModel,
  account: AccountViewModel,
  onOpen: (Gesture) -> Unit,
  onBack: () -> Unit,
) {
  val state by account.state.collectAsStateWithLifecycle()
  val list = state.list(id)

  Scaffold(topBar = { TopBar(onBack = onBack) }) { padding ->
    WithCatalogue(catalogue, Modifier.padding(padding)) { all ->
      when {
        list != null ->
          PullForNews(account) {
            ListPage(list, all.pick(list.gestures), account, onOpen, onBack)
          }
        state.ready -> Centered { Message(stringResource(R.string.not_found)) }
        else -> Loading()
      }
    }
  }
}

@Composable
private fun ListPage(
  list: MyList,
  gestures: List<Gesture>,
  account: AccountViewModel,
  onOpen: (Gesture) -> Unit,
  onBack: () -> Unit,
) {
  fun move(gesture: Gesture, up: Boolean) = account.act {
    val place = move(list.id, gesture.slug, up, gestures.map { it.slug }.toSet())
    account.say(R.string.moved, gesture.name, place)
  }

  LazyColumn(Modifier.fillMaxSize()) {
    item { ListHeader(list, gestures.isEmpty(), account, onBack) }
    // The key moves the focus along with the gesture.
    itemsIndexed(gestures, key = { _, gesture -> gesture.slug }) { index, gesture ->
      ListItem(
        headlineContent = { Text(gesture.name) },
        Modifier.clickable { onOpen(gesture) },
        trailingContent = {
          Row {
            MoveButton(
              R.drawable.ic_up,
              stringResource(R.string.move_up, gesture.name),
              canMove = index > 0,
              onClick = { move(gesture, up = true) },
            )
            MoveButton(
              R.drawable.ic_down,
              stringResource(R.string.move_down, gesture.name),
              canMove = index < gestures.lastIndex,
              onClick = { move(gesture, up = false) },
            )
            IconButton({
              account.act {
                removeFromList(list.id, gesture.slug)
                account.say(R.string.removed, gesture.name)
              }
            }) {
              Icon(
                painterResource(R.drawable.ic_remove),
                stringResource(R.string.remove, gesture.name),
              )
            }
          }
        },
      )
    }
  }
}

/** Never really off at the end of the list, or someone on a keyboard loses their place. */
@Composable
private fun MoveButton(
  @DrawableRes icon: Int,
  label: String,
  canMove: Boolean,
  onClick: () -> Unit,
) {
  val color = LocalContentColor.current
  IconButton(
    onClick = { if (canMove) onClick() },
    Modifier.semantics { if (!canMove) disabled() },
  ) {
    Icon(painterResource(icon), label, tint = if (canMove) color else color.copy(alpha = 0.38f))
  }
}

@Composable
private fun ListHeader(
  list: MyList,
  isEmpty: Boolean,
  account: AccountViewModel,
  onBack: () -> Unit,
) {
  val context = LocalContext.current
  var editing by rememberSaveable { mutableStateOf(false) }
  var deleting by rememberSaveable { mutableStateOf(false) }

  Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
    ListTitle(list.name, list.notes)
    Text(stringResource(R.string.share_list_help))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      Button({
        account.act {
          val link = list.shareUrl ?: shareList(list.id).shareUrl
          if (link != null) context.share(list.name, link)
        }
      }) {
        Text(stringResource(R.string.share_list))
      }
      if (list.shareUrl != null) {
        TextButton({ account.act { stopSharing(list.id) } }) {
          Text(stringResource(R.string.stop_sharing))
        }
      }
      TextButton({ editing = true }) { Text(stringResource(R.string.edit_list)) }
      TextButton({ deleting = true }) { Text(stringResource(R.string.delete_list)) }
    }
    if (isEmpty) Text(stringResource(R.string.empty_list))
  }

  if (editing) {
    ListDialog(account, list, onClose = { editing = false }) { name, notes ->
      editList(list.id, name, notes)
    }
  }
  if (deleting) {
    ActionDialog(
      account,
      title = stringResource(R.string.delete_list),
      confirm = stringResource(R.string.delete_list_sure),
      onDismiss = { deleting = false },
      onDone = onBack,
      action = { deleteList(list.id) },
    ) {
      Text(stringResource(R.string.delete_list_help))
    }
  }
}

/** On the page itself, because a name can be too long for the bar. */
@Composable
fun ListTitle(name: String, notes: String?) {
  Text(name, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
  if (!notes.isNullOrEmpty()) Text(notes)
}
