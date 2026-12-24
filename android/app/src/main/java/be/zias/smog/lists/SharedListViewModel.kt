package be.zias.smog.lists

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import be.zias.smog.data.Refused
import be.zias.smog.data.SharedList
import be.zias.smog.data.SmogApi
import be.zias.smog.data.ask
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Loading when both are null. */
data class SharedListState(val list: SharedList? = null, val problem: String? = null)

/** The list behind a view link. Needs no account, and internet. */
class SharedListViewModel(private val api: SmogApi, private val token: String) : ViewModel() {
  private val _state = MutableStateFlow(SharedListState())
  val state: StateFlow<SharedListState> = _state.asStateFlow()

  /** Runs each time the screen opens, because the link can stop working. */
  fun load() {
    _state.update { it.copy(problem = null) }
    viewModelScope.launch {
      try {
        _state.value = SharedListState(ask { api.sharedList(token) })
      } catch (e: Refused) {
        // Offline we keep what we had.
        _state.update { SharedListState(it.list.takeIf { e.code != "not_found" }, e.code) }
      }
    }
  }
}
