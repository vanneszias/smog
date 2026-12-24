package be.zias.smog.gestures

import be.zias.smog.data.Gesture
import be.zias.smog.data.Health
import be.zias.smog.data.SmogApi
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

@OptIn(ExperimentalCoroutinesApi::class)
class GestureViewModelTest {
  private val hallo = Gesture(slug = "hallo", name = "Hallo")
  private var answer: () -> Gesture = { hallo }
  private val locales = mutableListOf<String>()
  private val api =
    object : SmogApi {
      override suspend fun health(): Health = Health(ok = true)

      override suspend fun gesture(slug: String, locale: String): Gesture {
        locales += locale
        return answer()
      }
    }
  private val viewModel = GestureViewModel(api, "hallo")

  @Before fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

  @After fun tearDown() = Dispatchers.resetMain()

  @Test
  fun loadsOncePerLanguage() {
    viewModel.show("nl")
    viewModel.show("nl")
    viewModel.show("fr")
    assertEquals(GestureState.Loaded(hallo), viewModel.state.value)
    assertEquals(listOf("nl", "fr"), locales)
  }

  @Test
  fun retryAfterNoInternet() {
    answer = { throw IOException("offline") }
    viewModel.show("nl")
    assertEquals(GestureState.Failed, viewModel.state.value)
    answer = { hallo }
    viewModel.retry()
    assertEquals(GestureState.Loaded(hallo), viewModel.state.value)
  }

  @Test
  fun onlyOurOwn404IsNotFound() {
    answer = { throw http404("""{"code":"not_found","message":"No gesture"}""") }
    viewModel.show("nl")
    assertEquals(GestureState.NotFound, viewModel.state.value)
    answer = { throw http404("<html>There is nothing here yet</html>") }
    viewModel.retry()
    assertEquals(GestureState.Failed, viewModel.state.value)
  }

  private fun http404(body: String) =
    HttpException(Response.error<Gesture>(404, body.toResponseBody()))
}
