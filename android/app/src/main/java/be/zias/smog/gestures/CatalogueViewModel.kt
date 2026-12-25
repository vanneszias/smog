package be.zias.smog.gestures

import android.graphics.Bitmap
import android.os.SystemClock
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import be.zias.smog.data.Catalogue
import be.zias.smog.data.CatalogueRepository
import be.zias.smog.data.Gesture
import kotlin.time.Duration.Companion.hours
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Loading when there is no catalogue and it did not fail. */
data class CatalogueState(
  val catalogue: Catalogue? = null,
  val failed: Boolean = false,
  val refreshing: Boolean = false,
)

class CatalogueViewModel(
  private val repository: CatalogueRepository,
  private val now: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel() {
  private val _state = MutableStateFlow(CatalogueState())
  val state: StateFlow<CatalogueState> = _state.asStateFlow()

  private var locale: String? = null
  private var fetchedAt: Long? = null
  private var job: Job? = null

  /** Runs each time the app comes to the front. Loads a new language, or when it was long ago. */
  fun show(locale: String) {
    if (locale != this.locale) {
      this.locale = locale
      fetchedAt = null
      _state.value = CatalogueState()
      load(locale)
    } else if (job?.isActive != true && isOld()) {
      load(locale)
    }
  }

  /** Someone pulled down, or tapped "try again". */
  fun refresh() {
    _state.update { it.copy(failed = false, refreshing = true) }
    locale?.let(::load)
  }

  /** Asks the server again, and waits for the answer. Then the newest we have of [gesture]. */
  suspend fun newest(gesture: Gesture): Gesture? {
    refresh()
    job?.join()
    return _state.value.catalogue?.gestures?.find { it.slug == gesture.slug }
  }

  suspend fun logo(url: String): Bitmap? = repository.logo(url)

  private fun load(locale: String) {
    job?.cancel()
    job = viewModelScope.launch {
      if (_state.value.catalogue == null) {
        repository.saved(locale)?.let { saved ->
          _state.update { it.copy(catalogue = saved, failed = false) }
        }
      }
      val fresh = repository.fetch(locale)
      if (fresh != null) {
        fetchedAt = now()
        _state.value = CatalogueState(fresh)
      } else {
        // With a copy there is nothing to complain about.
        _state.update { it.copy(failed = it.catalogue == null, refreshing = false) }
      }
    }
  }

  private fun isOld(): Boolean = fetchedAt.let { it == null || now() - it > MAX_AGE }

  private companion object {
    val MAX_AGE = 1.hours.inWholeMilliseconds
  }
}
