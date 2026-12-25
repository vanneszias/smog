package be.zias.smog.account

import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.BuildConfig
import be.zias.smog.R
import be.zias.smog.data.User
import be.zias.smog.gestures.ChoiceMenu
import be.zias.smog.gestures.Loading
import be.zias.smog.gestures.TextLink

/** The same length as on the server. */
const val MAX_NAME = 80

private val languages = mapOf("nl" to "Nederlands", "en" to "English", "fr" to "Français")

@Composable
fun AccountScreen(viewModel: AccountViewModel) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val user = state.account?.user
  when {
    user != null -> SignedInScreen(viewModel, user)
    state.ready -> SignInScreen(viewModel, onBack = null)
    else -> Loading()
  }
}

@Composable
private fun SignedInScreen(viewModel: AccountViewModel, user: User) {
  var name by rememberSaveable(user.name) { mutableStateOf(user.name.orEmpty()) }
  var locale by rememberSaveable(user.locale) { mutableStateOf(user.locale) }
  var deleting by rememberSaveable { mutableStateOf(false) }

  FormScreen(stringResource(R.string.account), onBack = null) {
    Text(stringResource(R.string.signed_in_as, user.email))
    OutlinedTextField(
      name,
      onValueChange = { name = it.take(MAX_NAME) },
      Modifier.semantics { contentType = ContentType.PersonFullName },
      label = { Text(stringResource(R.string.name)) },
      singleLine = true,
    )
    ChoiceMenu(
      stringResource(R.string.language),
      languages.keys.toList(),
      locale,
      nameOf = { languages[it] ?: it },
      onSelect = { locale = it },
    )
    Text(stringResource(R.string.language_help))
    Button({
      viewModel.act {
        updateUser(name.trim(), locale)
        viewModel.say(R.string.saved)
      }
    }) {
      Text(stringResource(R.string.save))
    }
    TextButton({ viewModel.act { signOut() } }) { Text(stringResource(R.string.sign_out)) }
    TextButton({ deleting = true }) { Text(stringResource(R.string.delete_account)) }
    LegalLinks()
  }

  if (deleting) {
    ActionDialog(
      viewModel,
      title = stringResource(R.string.delete_account),
      confirm = stringResource(R.string.delete_account_sure),
      onDismiss = { deleting = false },
      onDone = { deleting = false },
      action = { deleteAccount() },
    ) {
      Text(stringResource(R.string.delete_account_help))
    }
  }
}

/** Both stores want these in the app. The site shows them in the language of the browser. */
@Composable
fun LegalLinks() {
  TextLink(stringResource(R.string.privacy), "${BuildConfig.SITE_URL}/privacy")
  TextLink(stringResource(R.string.terms), "${BuildConfig.SITE_URL}/terms")
}
