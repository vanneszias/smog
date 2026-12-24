package be.zias.smog.lists

import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import be.zias.smog.R
import be.zias.smog.account.AccountViewModel
import be.zias.smog.account.ActionDialog
import be.zias.smog.account.MAX_NAME
import be.zias.smog.data.AccountRepository
import be.zias.smog.data.MyList

/** The same length as on the server. */
private const val MAX_NOTES = 280

/** Asks a name and notes, for a new list or for [list]. */
@Composable
fun ListDialog(
  viewModel: AccountViewModel,
  list: MyList?,
  onClose: () -> Unit,
  onSave: suspend AccountRepository.(name: String, notes: String) -> Unit,
) {
  var name by rememberSaveable { mutableStateOf(list?.name.orEmpty()) }
  var notes by rememberSaveable { mutableStateOf(list?.notes.orEmpty()) }

  ActionDialog(
    viewModel,
    title = stringResource(if (list == null) R.string.new_list else R.string.edit_list),
    confirm = stringResource(if (list == null) R.string.create_list else R.string.save),
    onDismiss = onClose,
    onDone = onClose,
    action = { onSave(name.trim(), notes.trim()) },
    enabled = name.isNotBlank(),
  ) {
    OutlinedTextField(
      name,
      onValueChange = { name = it.take(MAX_NAME) },
      label = { Text(stringResource(R.string.name)) },
      singleLine = true,
    )
    OutlinedTextField(
      notes,
      onValueChange = { notes = it.take(MAX_NOTES) },
      label = { Text(stringResource(R.string.notes)) },
    )
  }
}
