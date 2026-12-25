package be.zias.smog.gestures

import be.zias.smog.FakeApi
import be.zias.smog.catalogue
import be.zias.smog.data.CatalogueRepository
import kotlin.time.Duration.Companion.hours
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** With real files, so this also tests the copy on disk. */
@OptIn(ExperimentalCoroutinesApi::class)
class CatalogueViewModelTest {
  @get:Rule val folder = TemporaryFolder()

  private val api = FakeApi()
  private var now = 0L

  /** A new one is like starting the app again. */
  private fun start() =
    CatalogueViewModel(
      CatalogueRepository(api, folder.root, UnconfinedTestDispatcher()),
      now = { now },
    )

  @Before fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

  @After fun tearDown() = Dispatchers.resetMain()

  @Test
  fun offlineShowsTheCopyOfThatLanguage() {
    api.onGestures = { catalogue }
    start().show("nl")
    api.onGestures = FakeApi().onGestures

    val viewModel = start()
    viewModel.show("nl")
    assertEquals(CatalogueState(catalogue), viewModel.state.value)
    viewModel.refresh()
    assertEquals(CatalogueState(catalogue), viewModel.state.value)
    viewModel.show("fr")
    assertEquals(CatalogueState(failed = true), viewModel.state.value)
  }

  @Test
  fun brokenOrOldCopyIsIgnored() {
    for (text in listOf("""{"gestures":[""", """{"version":1}""", "")) {
      folder.root.resolve("gestures-nl.json").writeText(text)
      val viewModel = start()
      viewModel.show("nl")
      assertEquals(CatalogueState(failed = true), viewModel.state.value)
    }
  }

  @Test
  fun copyWithoutVideoUrlsLoadsAgain() {
    // What the app saved when the videos were still at Mux.
    val old = """{"gestures":[{"slug":"aap","name":"Aap","playbackId":"video"}],"categories":[]}"""
    folder.root.resolve("gestures-nl.json").writeText(old)
    api.onGestures = { catalogue }
    val viewModel = start()
    viewModel.show("nl")
    assertEquals(CatalogueState(catalogue), viewModel.state.value)

    // The new copy took its place.
    api.onGestures = FakeApi().onGestures
    val offline = start()
    offline.show("nl")
    assertEquals(CatalogueState(catalogue), offline.state.value)
  }

  @Test
  fun retryAfterNoInternet() {
    val viewModel = start()
    viewModel.show("nl")
    assertEquals(CatalogueState(failed = true), viewModel.state.value)
    api.onGestures = { catalogue }
    viewModel.refresh()
    assertEquals(CatalogueState(catalogue), viewModel.state.value)
  }

  @Test
  fun refreshesInFrontOnlyAfterAnHour() {
    api.onGestures = { catalogue }
    val viewModel = start()
    viewModel.show("nl")
    now += 1.hours.inWholeMilliseconds
    viewModel.show("nl")
    assertEquals(listOf("nl"), api.calls)
    now += 1
    viewModel.show("nl")
    assertEquals(listOf("nl", "nl"), api.calls)
  }
}
