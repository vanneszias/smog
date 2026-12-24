package be.zias.smog.gestures

import be.zias.smog.FakeApi
import be.zias.smog.aap
import be.zias.smog.data.SearchResults
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SearchViewModelTest {
  private val api = FakeApi()
  private val viewModel = SearchViewModel(api)
  private val found = SearchState.Found(listOf(aap))

  @Before fun setUp() = Dispatchers.setMain(StandardTestDispatcher())

  @After fun tearDown() = Dispatchers.resetMain()

  @Test
  fun lateAnswerDoesNotReplaceANewerOne() = runTest {
    val late = CompletableDeferred<SearchResults>()
    api.onSearch = { if (it == "a") late.await() else SearchResults(listOf(aap)) }
    viewModel.type("a", "nl")
    advanceUntilIdle()
    viewModel.type("aap", "nl")
    advanceUntilIdle()
    late.complete(SearchResults(emptyList()))
    advanceUntilIdle()
    assertEquals(listOf("a", "aap"), api.calls)
    assertEquals(found, viewModel.state.value)
  }

  @Test
  fun waitsWhileTypingButNotAfterEnter() = runTest {
    api.onSearch = { SearchResults(listOf(aap)) }
    viewModel.type("a", "nl")
    viewModel.type("aa", "nl")
    runCurrent()
    assertEquals(emptyList<String>(), api.calls)
    viewModel.searchNow()
    runCurrent()
    assertEquals(listOf("aa"), api.calls)
    viewModel.type(" ", "nl")
    assertEquals(SearchState.Start, viewModel.state.value)
  }

  @Test
  fun retryAfterNoInternet() = runTest {
    viewModel.type("aap", "nl")
    advanceUntilIdle()
    assertEquals(SearchState.Failed, viewModel.state.value)
    api.onSearch = { SearchResults(listOf(aap)) }
    viewModel.searchNow()
    assertEquals(SearchState.Loading, viewModel.state.value)
    advanceUntilIdle()
    assertEquals(found, viewModel.state.value)
  }
}
