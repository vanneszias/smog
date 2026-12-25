package be.zias.smog.gestures

import be.zias.smog.FakeApi
import be.zias.smog.aap
import be.zias.smog.catalogue
import be.zias.smog.data.CatalogueRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

@OptIn(ExperimentalCoroutinesApi::class)
class NewVideoTest {
  @get:Rule val folder = TemporaryFolder()

  private val api = FakeApi()
  private val replaced = aap.copy(videoUrl = "https://example.com/videos/new.mp4")
  private lateinit var viewModel: CatalogueViewModel
  private lateinit var newVideo: NewVideo

  /** The app starts with the old address. */
  @Before
  fun setUp() {
    Dispatchers.setMain(UnconfinedTestDispatcher())
    api.onGestures = { catalogue }
    val repository = CatalogueRepository(api, folder.root, UnconfinedTestDispatcher())
    viewModel = CatalogueViewModel(repository, now = { 0 })
    viewModel.show("nl")
    api.calls.clear()
    newVideo = NewVideo(viewModel)
  }

  @After fun tearDown() = Dispatchers.resetMain()

  @Test
  fun findsTheNewAddress() = runTest {
    api.onGestures = { catalogue.copy(gestures = listOf(replaced)) }
    assertTrue(newVideo.find(aap))
    assertEquals(listOf(replaced), viewModel.state.value.catalogue?.gestures)
  }

  @Test
  fun givesUpWhenNothingChanged() = runTest {
    assertFalse(newVideo.find(aap))
    api.onGestures = { catalogue.copy(gestures = emptyList()) }
    assertFalse(NewVideo(viewModel).find(aap))
  }

  @Test
  fun offlineKeepsTheCatalogue() = runTest {
    api.onGestures = FakeApi().onGestures
    assertFalse(newVideo.find(aap))
    assertEquals(CatalogueState(catalogue), viewModel.state.value)
  }

  @Test
  fun asksOnlyOnceUntilSomeoneTriesAgain() = runTest {
    api.onGestures = { catalogue.copy(gestures = listOf(replaced)) }
    newVideo.find(aap)
    assertFalse(newVideo.find(replaced)) // the new one does not load either
    assertEquals(listOf("nl"), api.calls)

    newVideo.allowAgain()
    newVideo.find(replaced)
    assertEquals(listOf("nl", "nl"), api.calls)
  }
}
