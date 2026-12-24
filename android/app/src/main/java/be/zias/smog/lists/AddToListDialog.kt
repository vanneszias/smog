package be.zias.smog.lists

import androidx.compose.foundation.clickable
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import be.zias.smog.R
import be.zias.smog.account.AccountViewModel
import be.zias.smog.data.MyList

/** Shows the lists without this gesture, and a way to make a new one. */
@Composable
fun AddToListDialog(
  viewModel: AccountViewModel,
  lists: List<MyList>,
  slug: String,
  onClose: () -> Unit,
) {
  var making by rememberSaveable { mutableStateOf(false) }

  if (making) {
    ListDialog(viewModel, list = null, onClose) { name, notes ->
      addToList(createList(name, notes).id, slug)
      viewModel.say(R.string.added, name)
    }
    return
  }
  AlertDialog(
    onDismissRequest = onClose,
    title = { Text(stringResource(R.string.add_to_list)) },
    text = {
      LazyColumn {
        items(lists.filter { slug !in it.gestures }) { list ->
          ListItem(
            headlineContent = { Text(list.name) },
            Modifier.clickable {
              onClose()
              viewModel.act {
                addToList(list.id, slug)
                viewModel.say(R.string.added, list.name)
              }
            },
            colors = ListItemDefaults.colors(containerColor = Color.Transparent),
          )
        }
      }
    },
    confirmButton = { TextButton({ making = true }) { Text(stringResource(R.string.new_list)) } },
    dismissButton = { TextButton(onClose) { Text(stringResource(R.string.cancel)) } },
  )
}
