package be.zias.smog.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import be.zias.smog.R
import be.zias.smog.data.AccountRepository
import be.zias.smog.gestures.Message

/** Stays open until it worked, and says what went wrong. */
@Composable
fun ActionDialog(
  viewModel: AccountViewModel,
  title: String,
  confirm: String,
  onDismiss: () -> Unit,
  onDone: () -> Unit,
  action: suspend AccountRepository.() -> Unit,
  enabled: Boolean = true,
  content: @Composable () -> Unit,
) {
  var busy by remember { mutableStateOf(false) }
  var problem by remember { mutableStateOf<Int?>(null) }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(title) },
    text = {
      Column(
        Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(16.dp),
      ) {
        content()
        problem?.let { Message(stringResource(it)) }
      }
    },
    confirmButton = {
      TextButton(
        onClick = {
          busy = true
          problem = null
          viewModel.act(
            onProblem = {
              busy = false
              problem = it
            },
            onDone = onDone,
            action = action,
          )
        },
        enabled = enabled && !busy,
      ) {
        Text(confirm)
      }
    },
    dismissButton = { TextButton(onDismiss) { Text(stringResource(R.string.cancel)) } },
  )
}
