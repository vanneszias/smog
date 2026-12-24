package be.zias.smog.gestures

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import be.zias.smog.data.Gesture
import be.zias.smog.data.SmogApi
import be.zias.smog.data.answerOrNull
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface SearchState {
  data object Start : SearchState

  data object Loading : SearchState

  data object Failed : SearchState

  data class Found(val gestures: List<Gesture>) : SearchState
}

/** The server searches and sorts. We only ask and show. */
class SearchViewModel(private val api: SmogApi) : ViewModel() {
  private data class Question(val words: String, val locale: String)

  private val _state = MutableStateFlow<SearchState>(SearchState.Start)
  val state: StateFlow<SearchState> = _state.asStateFlow()

  private var question: Question? = null
  private var job: Job? = null

  /** Waits until someone stops typing. The same words again do nothing, like after rotating. */
  fun type(words: String, locale: String) {
    val new = Question(words.trim(), locale)
    if (new == question) return
    question = new
    ask(new, wait = 300)
  }

  /** Enter, or "try again". */
  fun searchNow() {
    question?.let { ask(it, wait = 0) }
  }

  private fun ask(question: Question, wait: Long) {
    // Stops the older question, so its late answer never replaces a newer one.
    job?.cancel()
    if (question.words.isEmpty()) {
      _state.value = SearchState.Start
      return
    }
    // Gestures stay on screen until the new ones are here.
    val current = _state.value
    if (current !is SearchState.Found || current.gestures.isEmpty()) {
      _state.value = SearchState.Loading
    }
    job = viewModelScope.launch {
      delay(wait)
      val answer = answerOrNull { api.search(question.words, question.locale) }
      _state.value = answer?.let { SearchState.Found(it.gestures) } ?: SearchState.Failed
    }
  }
}
