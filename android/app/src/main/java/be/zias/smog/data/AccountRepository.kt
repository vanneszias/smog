package be.zias.smog.data

import android.util.Log
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException

/** Who is signed in, as the server last told us. The whole thing is one locked file. */
@Serializable
data class Account(
  val token: String,
  val user: User,
  /** Null until the first answer after signing in. */
  val lists: Lists? = null,
  /** Only for teachers. Null until the first answer. */
  val lessons: List<MyList>? = null,
) {
  /** Someone who is no longer a teacher loses the lessons. */
  fun withUser(user: User) = copy(user = user, lessons = lessons.takeIf { user.isTeacher })
}

data class Mine(
  /** False until we read the disk. */
  val ready: Boolean = false,
  val account: Account? = null,
  /** Favorites that are not in an account yet. Newest first. */
  val guest: List<String> = emptyList(),
  /** Lists from the old app that are not in an account yet. Null until we got them. */
  val oldLists: List<SharedList>? = null,
  /** Favorites we show already, while the server still has to answer. */
  val wishes: Map<String, Boolean> = emptyMap(),
  /** The last refresh did not work. */
  val failed: Boolean = false,
) {
  /** Slugs, newest first. */
  val favorites: List<String> = run {
    val added = wishes.filterValues { it }.keys.reversed()
    val removed = wishes.filterValues { !it }.keys
    (added + guest + account?.lists?.favorites.orEmpty()).distinct() - removed
  }

  fun list(id: String): MyList? = account?.lists?.lists?.find { it.id == id }

  fun lesson(id: String): MyList? = account?.lessons?.find { it.id == id }
}

/**
 * The user, favorites, lists and lessons. Call it from the main thread. Everything that can fail
 * throws [Refused].
 */
class AccountRepository(
  private val api: SmogApi,
  private val vault: Vault,
  private val guestFile: File,
  /** This file also says that we have everything from the old app. */
  private val oldListsFile: File,
  private val oldApp: OldApp,
  private val browser: BrowserSignIn,
  // One at a time, so files change in the same order as the state.
  private val disk: CoroutineDispatcher = Dispatchers.IO.limitedParallelism(1),
) {
  private val _state = MutableStateFlow(Mine())
  val state: StateFlow<Mine> = _state.asStateFlow()

  /** Calls wait for each other, so an older answer never replaces a newer one. */
  private val turn = Mutex()

  /** Shows the copy on disk, then asks the server. Only throws when we got signed out. */
  suspend fun refresh() {
    readDiskOnce()
    quietly(::bringOver)
    if (state.value.account == null) return
    _state.update { it.copy(failed = false) }
    quietly(::joinOldLists) // Before we load the lists, so they are in there.
    // The user goes before the lessons, because the role can change.
    val worked =
      listOf(
        quietly(::joinGuest),
        quietly(::loadUser),
        quietly(::loadLists),
        quietly(::loadLessons),
      )
    _state.update { it.copy(failed = false in worked) }
  }

  suspend fun sendCode(email: String, locale: String) = ask {
    api.sendCode(CodeRequest(email, locale))
  }

  /** Call [refresh] after this. It also brings the guest favorites along. */
  suspend fun signIn(email: String, code: String, locale: String) {
    enter(ask { api.signIn(SignInRequest(email, code, locale)) })
  }

  /** The address to open in the browser. It ends with a link to [finishSignIn]. */
  suspend fun startSignIn(provider: Provider, locale: String): String = onDisk {
    try {
      browser.start(provider, locale)
    } catch (_: IOException) {
      throw Refused(FAILED)
    }
  }

  /**
   * The browser came back, without a code when it did not work. False when nobody asked for it.
   * Call [refresh] after this, like after [signIn].
   */
  suspend fun finishSignIn(code: String?): Boolean {
    readDiskOnce() // The app can start with this.
    val verifier = onDisk { browser.verifier() }
    if (verifier == null || state.value.account != null) return false
    // This can be about an earlier try, so the newest one stays.
    if (code == null) throw Refused(FAILED)
    // A code from an earlier try is refused. Then the newest one can still work.
    val signedIn = ask { api.signInFromBrowser(BrowserCode(code, verifier)) }
    if (onDisk { browser.verifier() } != verifier) return false
    enter(signedIn)
    return true
  }

  private suspend fun enter(signedIn: SignedIn) {
    val account = Account(signedIn.token, signedIn.user)
    _state.update { it.copy(account = account, wishes = emptyMap()) }
    onDisk {
      browser.clear()
      vault.clear()
      vault.write(apiJson.encodeToString(account))
    }
  }

  /** Also works offline. Then the token stays valid on the server until it runs out. */
  suspend fun signOut() {
    val token = state.value.account?.token ?: return
    forget()
    answerOrNull { api.signOut(bearer(token)) }
  }

  suspend fun updateUser(name: String, locale: String) = signedIn { token ->
    val user = api.updateMe(bearer(token), AccountChanges(name, locale))
    change(token) { it.withUser(user) }
  }

  suspend fun deleteAccount() = signedIn { token ->
    api.deleteMe(bearer(token))
    if (state.value.account?.token == token) forget()
  }

  /** Shows it at once. Takes it back when the server cannot be reached. */
  suspend fun setFavorite(slug: String, on: Boolean) {
    if (state.value.account == null) {
      val others = state.value.guest - slug
      keepGuest(if (on) listOf(slug) + others else others)
      return
    }
    _state.update { it.copy(wishes = it.wishes - slug + (slug to on)) }
    try {
      signedIn { token ->
        // Someone may have tapped again while we waited. Only the last tap counts.
        val wanted = state.value.wishes[slug] ?: return@signedIn
        if (wanted) {
          api.addFavorites(bearer(token), NewFavorites(listOf(slug)))
        } else {
          api.removeFavorite(bearer(token), slug)
          if (slug in state.value.guest) keepGuest(state.value.guest - slug)
        }
        changeLists(token) {
          val others = it.favorites - slug
          it.copy(favorites = if (wanted) listOf(slug) + others else others)
        }
      }
    } finally {
      _state.update { if (it.wishes[slug] == on) it.copy(wishes = it.wishes - slug) else it }
    }
  }

  suspend fun createList(name: String, notes: String): MyList = changeList { bearer ->
    api.createList(bearer, ListChanges(name, notes))
  }

  suspend fun editList(id: String, name: String, notes: String): MyList = changeList { bearer ->
    api.updateList(bearer, id, ListChanges(name, notes))
  }

  suspend fun deleteList(id: String) = signedIn { token ->
    api.deleteList(bearer(token), id)
    changeLists(token) { mine -> mine.copy(lists = mine.lists.filter { it.id != id }) }
  }

  suspend fun addToList(id: String, slug: String): MyList = changeList { bearer ->
    api.addToList(bearer, id, slug)
  }

  suspend fun removeFromList(id: String, slug: String): MyList = changeList { bearer ->
    api.removeFromList(bearer, id, slug)
  }

  /** Swaps with the one above or below that is on screen. Gives the new place, from 1. */
  suspend fun move(id: String, slug: String, up: Boolean, shown: Set<String>): Int {
    // Looks at the list when it is our turn, so two quick taps move two places.
    val list = changeList { bearer ->
      val list = state.value.list(id) ?: throw Refused("not_found")
      val visible = list.gestures.filter { it in shown }
      val place = visible.indexOf(slug)
      val other = visible.getOrNull(if (up) place - 1 else place + 1)
      if (place < 0) throw Refused("list_changed")
      if (other == null) return@changeList list
      val order =
        list.gestures.map {
          when (it) {
            slug -> other
            other -> slug
            else -> it
          }
        }
      api.updateList(bearer, id, ListChanges(gestures = order))
    }
    return list.gestures.filter { it in shown }.indexOf(slug) + 1
  }

  suspend fun shareList(id: String): MyList = changeList { bearer -> api.shareList(bearer, id) }

  suspend fun stopSharing(id: String): MyList = changeList { bearer -> api.stopSharing(bearer, id) }

  /** Asks the server what someone saved in the old app, until it works once. */
  private suspend fun bringOver() = turn.withLock {
    if (state.value.oldLists != null) return@withLock
    val id = onDisk { oldApp.guestId() } ?: return@withLock
    val old = ask { api.oldGuest(OldGuest(id)) }
    val saved = keepGuest((state.value.guest + old.favorites).distinct())
    if (!saved || !keepOldLists(old.lists)) return@withLock
    // After an empty answer the id stays, just in case. With lists we still need it to sign in.
    if (old.lists.isEmpty() && old.favorites.isNotEmpty()) onDisk { oldApp.forgetGuest() }
  }

  /** The lists leave this device only after the server said yes. */
  private suspend fun joinOldLists() = signedIn { token ->
    if (state.value.oldLists.isNullOrEmpty()) return@signedIn
    val id = onDisk { oldApp.guestId() } ?: return@signedIn
    api.joinOldLists(bearer(token), OldGuest(id))
    if (keepOldLists(emptyList())) onDisk { oldApp.forgetGuest() }
  }

  /** Is it on disk too? If not, we do this again later. */
  private suspend fun keepOldLists(lists: List<SharedList>): Boolean {
    val saved = onDisk { save(oldListsFile, lists) }
    if (saved) _state.update { it.copy(oldLists = lists) }
    return saved
  }

  /** Guest favorites leave this device only after the server said yes. */
  private suspend fun joinGuest() {
    if (state.value.guest.isEmpty()) return
    signedIn { token ->
      val sent = state.value.guest
      api.addFavorites(bearer(token), NewFavorites(sent))
      changeLists(token) { it.copy(favorites = (sent + it.favorites).distinct()) }
      keepGuest(state.value.guest - sent.toSet())
    }
  }

  private suspend fun loadUser() = signedIn { token ->
    val user = api.me(bearer(token))
    change(token) { it.withUser(user) }
  }

  private suspend fun loadLists() = signedIn { token ->
    val lists = api.lists(bearer(token))
    change(token) { it.copy(lists = lists) }
  }

  private suspend fun loadLessons() = signedIn { token ->
    if (state.value.account?.user?.isTeacher != true) return@signedIn
    val lessons =
      try {
        ask { api.lessons(bearer(token)) }.lessons
      } catch (e: Refused) {
        if (e.code != "not_allowed") throw e
        null // No longer a teacher.
      }
    change(token) { it.copy(lessons = lessons) }
  }

  /** The server answers with the changed list. When ours was old, we load them all again. */
  private suspend fun changeList(call: suspend (bearer: String) -> MyList): MyList =
    try {
      signedIn { token ->
        val list = call(bearer(token))
        changeLists(token) { mine ->
          val others = mine.lists.filter { it.id != list.id }
          mine.copy(lists = (others + list).sortedByDescending { it.updatedAt })
        }
        list
      }
    } catch (e: Refused) {
      if (e.code == "list_changed" || e.code == "not_found") quietly(::loadLists)
      throw e
    }

  /** Did it work? Only being signed out is worth a message. */
  private suspend fun quietly(action: suspend () -> Unit): Boolean =
    try {
      action()
      true
    } catch (e: Refused) {
      if (e.code == SIGNED_OUT) throw e
      false
    }

  /** One call with the token, when it is our turn. Is the token too old? Then we clean up. */
  private suspend fun <T> signedIn(action: suspend (token: String) -> T): T = turn.withLock {
    val token = state.value.account?.token ?: throw Refused(SIGNED_OUT)
    try {
      ask { action(token) }
    } catch (e: Refused) {
      if (e.code == SIGNED_OUT && state.value.account?.token == token) forget()
      throw e
    }
  }

  private fun bearer(token: String) = "Bearer $token"

  private suspend fun changeLists(token: String, change: (Lists) -> Lists) =
    change(token) { it.copy(lists = it.lists?.let(change)) }

  /** Did someone sign out while we waited? Then the answer is for nobody. */
  private suspend fun change(token: String, change: (Account) -> Account) {
    val old = state.value.account
    if (old?.token != token) throw Refused(SIGNED_OUT)
    val new = change(old)
    _state.update { it.copy(account = new) }
    onDisk { vault.write(apiJson.encodeToString(new)) }
  }

  private suspend fun forget() {
    _state.update { it.copy(account = null, wishes = emptyMap(), failed = false) }
    onDisk { vault.clear() }
  }

  /** Is it on disk too? */
  private suspend fun keepGuest(slugs: List<String>): Boolean {
    _state.update { it.copy(guest = slugs) }
    return onDisk { save(guestFile, slugs) }
  }

  private inline fun <reified T> save(file: File, value: T): Boolean =
    try {
      file.replaceWith(apiJson.encodeToString(value).toByteArray())
      true
    } catch (e: IOException) {
      Log.w("AccountRepository", "Could not save ${file.name}", e)
      false
    }

  private inline fun <reified T> load(file: File): T? =
    try {
      decodeOrNull<T>(file.readText())
    } catch (_: IOException) {
      null
    }

  private suspend fun readDiskOnce() = turn.withLock { if (!state.value.ready) readDisk() }

  private suspend fun readDisk() {
    val mine = onDisk {
      browser.verifier() // Removes an old one.
      Mine(
        ready = true,
        account = vault.read()?.let { decodeOrNull<Account>(it) },
        guest = load<List<String>>(guestFile).orEmpty(),
        oldLists = load<List<SharedList>>(oldListsFile),
      )
    }
    _state.update {
      it.copy(
        ready = true,
        account = mine.account,
        guest = mine.guest,
        oldLists = mine.oldLists,
      )
    }
  }

  private inline fun <reified T> decodeOrNull(text: String): T? =
    try {
      apiJson.decodeFromString<T>(text)
    } catch (_: SerializationException) {
      null
    }

  /** Finishes, also when someone closes the screen. */
  private suspend fun <T> onDisk(action: () -> T): T =
    withContext(disk + NonCancellable) { action() }
}
