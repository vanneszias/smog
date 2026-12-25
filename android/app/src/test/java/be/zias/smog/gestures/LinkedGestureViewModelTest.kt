package be.zias.smog.gestures

import be.zias.smog.FakeApi
import be.zias.smog.aap
import be.zias.smog.data.OFFLINE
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
class LinkedGestureViewModelTest {
  private val api = FakeApi()
  private val viewModel = LinkedGestureViewModel(api, "old-id")

  @Before fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

  @After fun tearDown() = Dispatchers.resetMain()

  @Test
  fun findsAnOldIdAfterBeingOffline() {
    viewModel.load("fr")
    assertEquals(LinkedGestureState(problem = OFFLINE), viewModel.state.value)
    api.onGesture = { aap }
    viewModel.load("fr")
    assertEquals(LinkedGestureState(aap), viewModel.state.value)
    assertEquals("gesture old-id fr", api.calls.last())
  }

  @Test
  fun unknown() {
    val answer = """{"code":"not_found","message":""}""".toResponseBody()
    api.onGesture = { throw HttpException(Response.error<Unit>(404, answer)) }
    viewModel.load("nl")
    assertEquals(LinkedGestureState(problem = "not_found"), viewModel.state.value)
  }
}
