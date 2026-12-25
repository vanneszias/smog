package be.zias.smog.account

import androidx.annotation.StringRes
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import be.zias.smog.R
import be.zias.smog.data.AccountRepository
import be.zias.smog.data.Mine
import be.zias.smog.data.OFFLINE
import be.zias.smog.data.Refused
import be.zias.smog.data.SIGNED_OUT
import be.zias.smog.navigation.Link
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch

/** A short text at the bottom of the screen. */
data class Notice(@StringRes val text: Int, val args: List<Any>)

/** The favorites, lists and account screens show the same state. */
class AccountViewModel(private val repository: AccountRepository) : ViewModel() {
  val state: StateFlow<Mine> = repository.state

  private val _notices = Channel<Notice>(Channel.UNLIMITED)
  val notices: Flow<Notice> = _notices.receiveAsFlow()

  fun say(@StringRes text: Int, vararg args: Any) {
    _notices.trySend(Notice(text, args.toList()))
  }

  /** Runs each time the app comes to the front, and when someone pulls down. */
  fun refresh(onDone: () -> Unit = {}) =
    act(
      onProblem = {
        say(it)
        onDone()
      },
      onDone = onDone,
    ) {
      refresh()
    }

  /** The browser came back. [onAsked] does not run for a link that nobody asked for. */
  fun finishSignIn(link: Link.SignIn, onAsked: () -> Unit) {
    viewModelScope.launch {
      try {
        if (!repository.finishSignIn(link.code)) return@launch
        refresh()
      } catch (e: Refused) {
        // Nobody typed a code, so do not talk about one.
        val text = if (e.code == "wrong_code") R.string.failed else problemText(e.code)
        if (!link.cancelled) say(text)
      }
      onAsked()
    }
  }

  /** Goes on when someone leaves the screen. A problem is a text to show. */
  fun act(
    onProblem: (Int) -> Unit = { say(it) },
    onDone: () -> Unit = {},
    action: suspend AccountRepository.() -> Unit,
  ) {
    viewModelScope.launch {
      try {
        repository.action()
      } catch (e: Refused) {
        onProblem(problemText(e.code))
        return@launch
      }
      onDone()
    }
  }
}

@StringRes
fun problemText(code: String): Int =
  when (code) {
    OFFLINE -> R.string.offline
    SIGNED_OUT -> R.string.signed_out
    "invalid_request" -> R.string.invalid_request
    "wrong_code" -> R.string.wrong_code
    "too_many" -> R.string.too_many
    "not_found" -> R.string.not_found
    "too_many_lists" -> R.string.too_many_lists
    "list_full" -> R.string.list_full
    "list_changed" -> R.string.list_changed
    "last_admin" -> R.string.last_admin
    else -> R.string.failed
  }
