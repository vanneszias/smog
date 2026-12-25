package be.zias.smog.account

import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import be.zias.smog.R
import be.zias.smog.data.AccountRepository
import be.zias.smog.data.FAILED
import be.zias.smog.data.Provider
import be.zias.smog.data.Refused
import be.zias.smog.gestures.Message

/** First the email address, then the code. Goes away by itself after signing in. */
@Composable
fun SignInScreen(viewModel: AccountViewModel, onBack: (() -> Unit)?) {
  val locale = stringResource(R.string.content_locale)
  val context = LocalContext.current
  var email by rememberSaveable { mutableStateOf("") }
  var sent by rememberSaveable { mutableStateOf(false) }
  var code by rememberSaveable { mutableStateOf("") }
  var busy by remember { mutableStateOf(false) }
  var problem by remember { mutableStateOf<Int?>(null) }

  fun submit(onDone: () -> Unit, action: suspend AccountRepository.() -> Unit) {
    if (busy) return
    busy = true
    problem = null
    viewModel.act(
      onProblem = {
        busy = false
        problem = it
      },
      onDone = {
        busy = false
        onDone()
      },
      action = action,
    )
  }

  fun sendCode() {
    if (email.isBlank()) return
    submit(onDone = { sent = true }) { sendCode(email.trim(), locale) }
  }

  fun signIn() {
    if (code.length < CODE_LENGTH) return
    submit(onDone = viewModel::refresh) { signIn(email.trim(), code, locale) }
  }

  fun openBrowser(provider: Provider) =
    submit(onDone = {}) {
      if (!context.openTab(startSignIn(provider, locale))) throw Refused(FAILED)
    }

  FormScreen(stringResource(R.string.sign_in), onBack) {
    if (!sent) {
      Text(stringResource(R.string.sign_in_intro))
      OutlinedTextField(
        email,
        onValueChange = { email = it },
        Modifier.semantics { contentType = ContentType.EmailAddress },
        label = { Text(stringResource(R.string.email)) },
        singleLine = true,
        keyboardOptions =
          KeyboardOptions(
            autoCorrectEnabled = false,
            keyboardType = KeyboardType.Email,
            imeAction = ImeAction.Send,
          ),
        keyboardActions = KeyboardActions { sendCode() },
      )
      problem?.let { Message(stringResource(it)) }
      Button(::sendCode, enabled = !busy && email.isNotBlank()) {
        Text(stringResource(R.string.send_code))
      }
      OutlinedButton({ openBrowser(Provider.Google) }, enabled = !busy) {
        Text(stringResource(R.string.continue_with_google))
      }
      OutlinedButton({ openBrowser(Provider.Apple) }, enabled = !busy) {
        Text(stringResource(R.string.continue_with_apple))
      }
      LegalLinks()
    } else {
      val focus = remember { FocusRequester() }
      LaunchedEffect(Unit) { focus.requestFocus() }
      Message(stringResource(R.string.code_sent, email.trim()))
      OutlinedTextField(
        code,
        onValueChange = { text -> code = text.filter { it in '0'..'9' }.take(CODE_LENGTH) },
        // So the keyboard can offer a code that works once.
        Modifier.focusRequester(focus).semantics { contentType = ContentType.SmsOtpCode },
        label = { Text(stringResource(R.string.code)) },
        singleLine = true,
        keyboardOptions =
          KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { signIn() },
      )
      problem?.let { Message(stringResource(it)) }
      Button(::signIn, enabled = !busy && code.length == CODE_LENGTH) {
        Text(stringResource(R.string.sign_in))
      }
      TextButton(
        onClick = {
          sent = false
          code = ""
          problem = null
        },
        enabled = !busy,
      ) {
        Text(stringResource(R.string.other_email))
      }
    }
  }
}

private const val CODE_LENGTH = 6
