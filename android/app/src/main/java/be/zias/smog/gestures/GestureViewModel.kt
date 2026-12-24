package be.zias.smog.gestures

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import be.zias.smog.data.Gesture
import be.zias.smog.data.SmogApi
import be.zias.smog.data.apiError
import java.io.IOException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.SerializationException
import retrofit2.HttpException

sealed interface GestureState {
  data object Loading : GestureState

  data object NotFound : GestureState

  data object Failed : GestureState

  data class Loaded(val gesture: Gesture) : GestureState
}

class GestureViewModel(private val api: SmogApi, private val slug: String) : ViewModel() {
  private val _state = MutableStateFlow<GestureState>(GestureState.Loading)
  val state: StateFlow<GestureState> = _state.asStateFlow()

  private var shownLocale: String? = null
  private var job: Job? = null

  /** Does nothing when this language is already here, so rotating does not load again. */
  fun show(locale: String) {
    if (locale != shownLocale) load(locale)
  }

  fun retry() {
    shownLocale?.let(::load)
  }

  private fun load(locale: String) {
    shownLocale = locale
    job?.cancel()
    _state.value = GestureState.Loading
    job = viewModelScope.launch {
      _state.value =
        try {
          GestureState.Loaded(api.gesture(slug, locale))
        } catch (e: HttpException) {
          if (e.apiError()?.code == "not_found") GestureState.NotFound else failed(e)
        } catch (e: IOException) {
          failed(e)
        } catch (e: SerializationException) {
          failed(e)
        }
    }
  }

  private fun failed(e: Exception): GestureState {
    Log.w("GestureViewModel", "Failed to load $slug", e)
    return GestureState.Failed
  }
}
