package be.zias.smog.gestures

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import be.zias.smog.data.Gesture
import be.zias.smog.data.Refused
import be.zias.smog.data.SmogApi
import be.zias.smog.data.ask
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Loading when both are null. */
data class LinkedGestureState(val gesture: Gesture? = null, val problem: String? = null)

/** The gesture behind a link that the catalogue does not know, like one with an old id. */
class LinkedGestureViewModel(private val api: SmogApi, private val slugOrOldId: String) :
  ViewModel() {
  private val _state = MutableStateFlow(LinkedGestureState())
  val state: StateFlow<LinkedGestureState> = _state.asStateFlow()

  fun load(locale: String) {
    _state.value = LinkedGestureState()
    viewModelScope.launch {
      _state.value =
        try {
          LinkedGestureState(ask { api.gesture(slugOrOldId, locale) })
        } catch (e: Refused) {
          LinkedGestureState(problem = e.code)
        }
    }
  }
}
