package be.zias.smog.data

import be.zias.smog.FakeApi
import be.zias.smog.aap
import be.zias.smog.catalogue
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import retrofit2.HttpException
import retrofit2.Response

@OptIn(ExperimentalCoroutinesApi::class)
class AccountRepositoryTest {
  @get:Rule val folder = TemporaryFolder()

  private val api = FakeApi()
  private val vault =
    object : Vault {
      var text: String? = null

      override fun read() = text

      override fun write(text: String) {
        this.text = text
      }

      override fun clear() {
        text = null
      }
    }

  private val oldApp =
    object : OldApp {
      var id: String? = null

      override fun guestId() = id

      override fun forgetGuest() {
        id = null
      }
    }

  private var now = 0L
  private val dispatcher = UnconfinedTestDispatcher()
  private val repository by lazy { start() }

  /** A new one is like starting the app again. */
  private fun start() =
    AccountRepository(
      api,
      vault,
      folder.root.resolve("favorites.json"),
      folder.root.resolve("old-lists.json"),
      oldApp,
      BrowserSignIn(folder.root.resolve("sign-in"), "https://site", now = { now }),
      dispatcher,
    )

  private fun test(body: suspend TestScope.() -> Unit) = runTest(dispatcher) { body() }

  private val online: suspend (String) -> Unit = {}
  private val offline: suspend (String) -> Unit = { throw IOException("offline") }

  private fun refuse(status: Int, code: String): Nothing =
    throw HttpException(
      Response.error<Unit>(status, """{"code":"$code","message":""}""".toResponseBody())
    )

  private suspend fun signIn() {
    api.onAccount = online
    repository.refresh()
    repository.signIn("someone@example.com", "123456", "nl")
    repository.refresh()
  }

  private suspend fun refused(action: suspend () -> Unit): String {
    try {
      action()
    } catch (e: Refused) {
      return e.code
    }
    fail("It worked")
    return ""
  }

  private fun list(id: String, vararg slugs: String) =
    MyList(id, id, gestures = slugs.toList(), updatedAt = "2026")

  @Test
  fun guestFavoritesStayOnTheDevice() = test {
    repository.refresh()
    repository.setFavorite("aap", true)
    repository.setFavorite("eten", true)
    repository.setFavorite("mama", true)
    repository.setFavorite("eten", false)
    val again = start()
    again.refresh()
    assertEquals(listOf("mama", "aap"), again.state.value.favorites)
    assertEquals(emptyList<String>(), api.calls)
  }

  @Test
  fun guestFavoritesJoinOnlyWhenTheServerSaysYes() = test {
    repository.refresh()
    repository.setFavorite("aap", true)
    repository.setFavorite("eten", true)
    api.lists = Lists(listOf("mama"), emptyList())
    api.onAccount = { if (it.startsWith("addFavorites")) throw IOException() }
    repository.signIn("someone@example.com", "123456", "nl")
    repository.refresh()
    assertEquals(listOf("eten", "aap"), repository.state.value.guest)
    assertEquals(listOf("eten", "aap", "mama"), repository.state.value.favorites)

    api.onAccount = online
    val again = start()
    again.refresh()
    assertEquals(emptyList<String>(), again.state.value.guest)
    assertEquals(listOf("eten", "aap", "mama"), again.state.value.favorites)
    assertEquals("[]", folder.root.resolve("favorites.json").readText())
  }

  @Test
  fun offlineShowsTheCopy() = test {
    api.lists = Lists(listOf("aap"), listOf(list("a", "aap")))
    signIn()
    api.onAccount = offline
    val again = start()
    again.refresh()
    assertEquals(api.user, again.state.value.account?.user)
    assertEquals(api.lists, again.state.value.account?.lists)
    assertTrue(again.state.value.failed)
  }

  @Test
  fun signedOutCleansUp() = test {
    signIn()
    assertNotNull(vault.text)
    api.onAccount = { refuse(401, SIGNED_OUT) }
    assertEquals(SIGNED_OUT, refused { repository.refresh() })
    assertNull(repository.state.value.account)
    assertNull(vault.text)
  }

  @Test
  fun signingOutWorksOffline() = test {
    signIn()
    api.onAccount = offline
    repository.signOut()
    assertNull(repository.state.value.account)
    assertNull(vault.text)
    assertEquals("signOut Bearer token", api.calls.last())
  }

  @Test
  fun favoriteShowsAtOnceAndComesBackOff() = test {
    signIn()
    val answer = CompletableDeferred<Unit>()
    api.onAccount = {
      answer.await()
      throw IOException()
    }
    var code: String? = null
    val job = launch { code = refused { repository.setFavorite("aap", true) } }
    assertEquals(listOf("aap"), repository.state.value.favorites)
    answer.complete(Unit)
    job.join()
    assertEquals(OFFLINE, code)
    assertEquals(emptyList<String>(), repository.state.value.favorites)
  }

  @Test
  fun lateAnswerDoesNotUndoANewerChange() = test {
    signIn()
    val late = CompletableDeferred<Unit>()
    api.onAccount = { if (it == "lists") late.await() }
    val refresh = launch { repository.refresh() }
    val tap = launch { repository.setFavorite("aap", true) }
    assertEquals(listOf("aap"), repository.state.value.favorites)
    late.complete(Unit)
    refresh.join()
    tap.join()
    assertEquals(listOf("aap"), repository.state.value.favorites)
    assertTrue(vault.text!!.contains("aap"))
  }

  @Test
  fun lateAnswerDoesNotSignInAgain() = test {
    signIn()
    val late = CompletableDeferred<Unit>()
    api.onAccount = { if (it == "lists") late.await() }
    val refresh = launch { refused { repository.refresh() } }
    repository.signOut()
    late.complete(Unit)
    refresh.join()
    assertNull(repository.state.value.account)
    assertNull(vault.text)
  }

  @Test
  fun movesPastAGestureWeDoNotKnow() = test {
    api.lists = Lists(emptyList(), listOf(list("a", "aap", "unknown", "eten")))
    signIn()
    assertEquals(1, repository.move("a", "eten", up = true, shown = setOf("aap", "eten")))
    assertEquals(listOf("eten", "unknown", "aap"), repository.state.value.list("a")?.gestures)
  }

  @Test
  fun changedListLoadsAgain() = test {
    api.lists = Lists(emptyList(), listOf(list("a", "aap", "eten")))
    signIn()
    api.lists = Lists(emptyList(), listOf(list("a", "aap", "eten", "mama")))
    api.onAccount = { if (it.startsWith("updateList")) refuse(409, "list_changed") }
    val code = refused { repository.move("a", "eten", up = true, shown = setOf("aap", "eten")) }
    assertEquals("list_changed", code)
    assertEquals(api.lists, repository.state.value.account?.lists)
  }

  private suspend fun signInAsTeacher() {
    api.user = api.user.copy(role = "teacher")
    api.lists = Lists(listOf("aap"), listOf(list("a", "aap")))
    api.lessons = Lessons(listOf(list("les", "eten")))
    signIn()
    assertEquals(api.lessons.lessons, repository.state.value.account?.lessons)
  }

  @Test
  fun teacherReadsLessonsOffline() = test {
    signInAsTeacher()
    api.onAccount = offline
    val again = start()
    again.refresh()
    assertEquals(listOf("eten"), again.state.value.lesson("les")?.gestures)
  }

  @Test
  fun onlyTeachersAskForLessons() = test {
    signIn()
    api.user = api.user.copy(role = "addedLater")
    repository.refresh()
    assertNull(repository.state.value.account?.lessons)
    assertTrue("lessons" !in api.calls)
    api.user = api.user.copy(role = "admin")
    repository.refresh()
    assertTrue("lessons" in api.calls)
  }

  @Test
  fun newRoleRemovesLessons() = test {
    signInAsTeacher()
    api.user = api.user.copy(role = "user")
    api.calls.clear()
    repository.refresh()
    assertNull(repository.state.value.account?.lessons)
    assertTrue("les\"" !in vault.text!!)
    assertTrue("lessons" !in api.calls)
  }

  @Test
  fun notAllowedRemovesLessons() = test {
    signInAsTeacher()
    api.onAccount = { if (it == "lessons") refuse(403, "not_allowed") }
    repository.refresh()
    assertNull(repository.state.value.account?.lessons)
    assertTrue("les\"" !in vault.text!!)
    assertEquals(api.lists, repository.state.value.account?.lists)
  }

  @Test
  fun failingLessonsKeepTheRest() = test {
    signInAsTeacher()
    api.lists = Lists(listOf("eten"), listOf(list("b", "eten")))
    api.onAccount = { if (it == "lessons") refuse(500, "failed") }
    repository.refresh()
    assertEquals(api.lists, repository.state.value.account?.lists)
    assertEquals(api.lessons.lessons, repository.state.value.account?.lessons)
  }

  @Test
  fun signingOutWipesLessons() = test {
    signInAsTeacher()
    repository.signOut()
    assertNull(repository.state.value.lesson("les"))
    assertNull(vault.text)
    // Someone else on the same phone.
    api.user = User("other@example.com", locale = "nl")
    signIn()
    assertNull(repository.state.value.account?.lessons)
  }

  private val atTable = SharedList("Aan tafel", "Thuis", listOf("eten", "aap"))
  private val fromOldApp = OldFavorites(listOf("eten", "aap"), listOf(atTable))

  private fun comeFromOldApp() {
    oldApp.id = "guest_1"
    api.onOldGuest = { fromOldApp }
  }

  private val verifier: String?
    get() = BrowserSignIn(folder.root.resolve("sign-in"), "", now = { now }).verifier()

  @Test
  fun browserSignInSurvivesAStopAndBringsEverything() = test {
    comeFromOldApp()
    repository.refresh()
    repository.setFavorite("mama", true)
    val address = repository.startSignIn(Provider.Google, "fr")
    val sent = verifier!!
    assertEquals(
      "https://site/sign-in/app/google?challenge=${challenge(sent)}&locale=fr",
      address,
    )

    api.onAccount = online
    val again = start()
    assertTrue(again.finishSignIn("code"))
    assertEquals("signInFromBrowser code $sent", api.calls.last())
    assertNull(verifier)
    again.refresh()
    assertEquals(listOf("mama", "eten", "aap"), api.lists.favorites)
    assertEquals(listOf("Aan tafel"), again.state.value.account?.lists?.lists?.map { it.name })
    // The same link again does nothing.
    api.calls.clear()
    assertFalse(again.finishSignIn("code"))
    assertEquals(emptyList<String>(), api.calls)
  }

  @Test
  fun ignoresABrowserNobodyAskedFor() = test {
    api.onAccount = online
    assertFalse(repository.finishSignIn("code"))
    assertFalse(repository.finishSignIn(null))
    repository.startSignIn(Provider.Apple, "nl")
    now += 21 * 60 * 1000
    assertFalse(repository.finishSignIn("code"))
    assertFalse(folder.root.resolve("sign-in").exists())
    assertEquals(emptyList<String>(), api.calls)
    assertNull(repository.state.value.account)
  }

  @Test
  fun failedInTheBrowser() = test {
    repository.startSignIn(Provider.Apple, "nl")
    assertEquals(FAILED, refused { repository.finishSignIn(null) })
    assertEquals(emptyList<String>(), api.calls)
    // It could be about an older try, so the newest one still works.
    api.onAccount = online
    assertTrue(repository.finishSignIn("code"))
  }

  @Test
  fun onlyTheNewestTryCounts() = test {
    repository.startSignIn(Provider.Google, "nl")
    val first = verifier
    repository.startSignIn(Provider.Apple, "nl")
    val second = verifier
    assertNotEquals(first, second)
    // The server only takes a code with its own verifier.
    api.onAccount = { if (it == "signInFromBrowser old $second") refuse(400, "wrong_code") }
    assertEquals("wrong_code", refused { repository.finishSignIn("old") })
    assertNull(repository.state.value.account)
    assertTrue(repository.finishSignIn("new"))
    assertNotNull(vault.text)
  }

  @Test
  fun newTryWhileTheServerThinks() = test {
    repository.startSignIn(Provider.Google, "nl")
    val answer = CompletableDeferred<Unit>()
    api.onAccount = { answer.await() }
    var finished: Boolean? = null
    val job = launch { finished = repository.finishSignIn("old") }
    repository.startSignIn(Provider.Google, "nl")
    answer.complete(Unit)
    job.join()
    assertEquals(false, finished)
    assertNull(repository.state.value.account)
    assertNotNull(verifier)
  }

  @Test
  fun offlineAfterTheBrowser() = test {
    repository.startSignIn(Provider.Google, "nl")
    assertEquals(OFFLINE, refused { repository.finishSignIn("code") })
    assertNull(repository.state.value.account)
  }

  @Test
  fun signingInWithACodeEndsTheBrowserTry() = test {
    repository.startSignIn(Provider.Google, "nl")
    signIn()
    assertNull(verifier)
    assertFalse(repository.finishSignIn("code"))
  }

  @Test
  fun freshInstallAsksNothing() = test {
    repository.refresh()
    assertNull(repository.state.value.oldLists)
    assertEquals(emptyList<String>(), api.calls)
    assertEquals(0, folder.root.list()?.size)
  }

  @Test
  fun oldFavoritesComeAfterTheNewOnes() = test {
    repository.refresh()
    repository.setFavorite("aap", true)
    repository.setFavorite("mama", true)
    comeFromOldApp()
    repository.refresh()
    assertEquals(listOf("mama", "aap", "eten"), repository.state.value.favorites)
    assertEquals(listOf(atTable), repository.state.value.oldLists)
    assertEquals("guest_1", oldApp.id) // The lists still need it.
  }

  @Test
  fun oldAppComesOverOnlyOnce() = test {
    comeFromOldApp()
    repository.refresh()
    repository.setFavorite("eten", false)
    val again = start()
    again.refresh()
    assertEquals(listOf("aap"), again.state.value.favorites)
    assertEquals(listOf(atTable), again.state.value.oldLists)
    assertEquals(listOf("oldGuest"), api.calls)
  }

  @Test
  fun withoutOldListsTheGuestIsForgotten() = test {
    comeFromOldApp()
    api.onOldGuest = { OldFavorites(listOf("aap"), emptyList()) }
    repository.refresh()
    assertNull(oldApp.id)
    assertEquals(listOf("aap"), start().apply { refresh() }.state.value.favorites)
    assertEquals(listOf("oldGuest"), api.calls)
  }

  @Test
  fun emptyAnswerIsDoneButKeepsTheGuest() = test {
    comeFromOldApp()
    api.onOldGuest = { OldFavorites(emptyList(), emptyList()) }
    repository.refresh()
    start().refresh()
    assertEquals(listOf("oldGuest"), api.calls)
    assertEquals("guest_1", oldApp.id)
  }

  @Test
  fun hiddenGesturesStayAndJoin() = test {
    oldApp.id = "guest_1"
    val list = SharedList("Dieren", "", listOf("hidden", "aap"))
    api.onOldGuest = { OldFavorites(listOf("aap", "hidden"), listOf(list)) }
    repository.refresh()
    repository.setFavorite("mama", true)
    val state = start().apply { refresh() }.state.value
    assertEquals(listOf(list), state.oldLists)
    assertEquals(listOf("mama", "aap", "hidden"), state.favorites)
    // Not on screen, until the catalogue has it.
    assertEquals(listOf(aap), catalogue.pick(state.favorites))
    val hidden = aap.copy(slug = "hidden")
    val later = catalogue.copy(gestures = listOf(aap, hidden))
    assertEquals(listOf(aap, hidden), later.pick(state.favorites))

    signIn()
    assertTrue("addFavorites [mama, aap, hidden]" in api.calls)
  }

  @Test
  fun oldAppTriesAgainLater() = test {
    comeFromOldApp()
    val problems =
      listOf<() -> Nothing>(
        { throw IOException("offline") },
        { refuse(429, "too_many") },
        { refuse(500, FAILED) },
        { refuse(503, FAILED) },
      )
    for (problem in problems) {
      api.calls.clear()
      api.onOldGuest = { problem() }
      repository.refresh()
      assertEquals(listOf("oldGuest"), api.calls)
      assertNull(repository.state.value.oldLists)
      assertEquals("guest_1", oldApp.id)
    }
    api.onOldGuest = { fromOldApp }
    repository.refresh()
    assertEquals(fromOldApp.favorites, repository.state.value.favorites)
  }

  @Test
  fun notDoneWhenTheDiskIsFull() = test {
    comeFromOldApp()
    val inTheWay = folder.root.resolve("favorites.json.tmp").apply { mkdir() }
    repository.refresh()
    assertNull(repository.state.value.oldLists)
    assertEquals("guest_1", oldApp.id)
    inTheWay.delete()
    val again = start()
    again.refresh()
    assertEquals(fromOldApp.favorites, again.state.value.favorites)
    assertEquals(listOf(atTable), again.state.value.oldLists)
  }

  @Test
  fun showsTheAppWhileTheServerThinks() = test {
    comeFromOldApp()
    val answer = CompletableDeferred<OldFavorites>()
    api.onOldGuest = { answer.await() }
    val refresh = launch { repository.refresh() }
    assertTrue(repository.state.value.ready)
    repository.setFavorite("mama", true)
    answer.complete(fromOldApp)
    refresh.join()
    assertEquals(listOf("mama", "eten", "aap"), repository.state.value.favorites)
  }

  @Test
  fun oldListsJoinTheAccount() = test {
    comeFromOldApp()
    signIn()
    val state = repository.state.value
    assertEquals(fromOldApp.favorites, state.account?.lists?.favorites)
    assertEquals(listOf("Aan tafel"), state.account?.lists?.lists?.map { it.name })
    assertEquals(emptyList<SharedList>(), state.oldLists)
    assertNull(oldApp.id)

    repository.signOut()
    val again = start()
    again.refresh()
    assertEquals(emptyList<String>(), again.state.value.favorites)
    assertEquals(emptyList<SharedList>(), again.state.value.oldLists)
    assertEquals(1, api.calls.count { it == "oldGuest" })
  }

  @Test
  fun someoneSignedInGetsTheOldOnesToo() = test {
    signIn()
    comeFromOldApp()
    repository.refresh()
    assertEquals(fromOldApp.favorites, api.lists.favorites)
    assertEquals(listOf("Aan tafel"), api.lists.lists.map { it.name })
    assertEquals(api.lists, repository.state.value.account?.lists)
  }

  @Test
  fun oldListsStayWhenJoiningFails() = test {
    comeFromOldApp()
    repository.refresh()
    val problems =
      listOf<() -> Nothing>(
        { throw IOException("offline") },
        { refuse(429, "too_many") },
        { refuse(404, "not_found") }, // The server does not know the guest any more.
      )
    api.onAccount = online
    repository.signIn("someone@example.com", "123456", "nl")
    for (problem in problems) {
      api.onAccount = { if (it.startsWith("joinOldLists")) problem() }
      val again = start()
      again.refresh()
      assertNotNull(again.state.value.account?.lists)
      assertEquals(listOf(atTable), again.state.value.oldLists)
      assertEquals("guest_1", oldApp.id)
    }

    api.onAccount = online
    val again = start()
    again.refresh()
    assertEquals(emptyList<SharedList>(), again.state.value.oldLists)
    assertEquals(listOf("Aan tafel"), again.state.value.account?.lists?.lists?.map { it.name })
    assertNull(oldApp.id)
  }

  @Test
  fun oldFileWithoutLessonsStillOpens() = test {
    vault.text =
      """{"token":"token","user":{"email":"someone@example.com","locale":"nl"},"lists":{"favorites":["aap"],"lists":[]}}"""
    repository.refresh()
    assertEquals(listOf("aap"), repository.state.value.favorites)
    assertNull(repository.state.value.account?.lessons)
  }
}
