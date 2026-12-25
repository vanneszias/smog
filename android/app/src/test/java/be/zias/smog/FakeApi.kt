package be.zias.smog

import be.zias.smog.data.AccountChanges
import be.zias.smog.data.BrowserCode
import be.zias.smog.data.Catalogue
import be.zias.smog.data.Category
import be.zias.smog.data.CodeRequest
import be.zias.smog.data.Gesture
import be.zias.smog.data.Lessons
import be.zias.smog.data.ListChanges
import be.zias.smog.data.Lists
import be.zias.smog.data.MyList
import be.zias.smog.data.NewFavorites
import be.zias.smog.data.OldFavorites
import be.zias.smog.data.OldGuest
import be.zias.smog.data.SearchResults
import be.zias.smog.data.SharedList
import be.zias.smog.data.SignInRequest
import be.zias.smog.data.SignedIn
import be.zias.smog.data.SmogApi
import be.zias.smog.data.User
import java.io.IOException
import okhttp3.ResponseBody

val aap =
  Gesture(
    "aap",
    "Aap",
    categories = listOf("dieren"),
    videoUrl = "https://example.com/videos/aap.mp4",
  )
val catalogue = Catalogue(listOf(aap), listOf(Category("dieren", "dieren")))

/** Offline until a test says what to answer. */
class FakeApi : SmogApi {
  var onGestures: () -> Catalogue = { throw IOException("offline") }
  var onGesture: (slugOrOldId: String) -> Gesture = { throw IOException("offline") }
  var onSearch: suspend (String) -> SearchResults = { throw IOException("offline") }
  /** Runs before each call about an account. */
  var onAccount: suspend (call: String) -> Unit = { throw IOException("offline") }
  var onLogo: () -> ResponseBody = { throw IOException("offline") }
  var onOldGuest: suspend (id: String) -> OldFavorites = { throw IOException("offline") }
  var user = User("someone@example.com", locale = "nl")
  var lists = Lists(emptyList(), emptyList())
  var lessons = Lessons(emptyList())
  val calls = mutableListOf<String>()

  private suspend fun account(call: String) {
    calls += call
    onAccount(call)
  }

  private fun change(id: String, change: (MyList) -> MyList): MyList {
    val list = change(lists.lists.first { it.id == id })
    lists = lists.copy(lists = lists.lists.map { if (it.id == id) list else it })
    return list
  }

  override suspend fun gestures(locale: String): Catalogue {
    calls += locale
    return onGestures()
  }

  override suspend fun gesture(slugOrOldId: String, locale: String): Gesture {
    calls += "gesture $slugOrOldId $locale"
    return onGesture(slugOrOldId)
  }

  override suspend fun search(words: String, locale: String): SearchResults {
    calls += words
    return onSearch(words)
  }

  override suspend fun sharedList(token: String): SharedList = throw IOException("offline")

  override suspend fun logo(url: String): ResponseBody = onLogo()

  override suspend fun sendCode(request: CodeRequest) = account("sendCode")

  override suspend fun signIn(request: SignInRequest): SignedIn {
    account("signIn")
    return SignedIn("token", user)
  }

  override suspend fun signInFromBrowser(request: BrowserCode): SignedIn {
    account("signInFromBrowser ${request.code} ${request.verifier}")
    return SignedIn("token", user)
  }

  override suspend fun signOut(bearer: String) = account("signOut $bearer")

  override suspend fun me(bearer: String): User {
    account("me")
    return user
  }

  override suspend fun updateMe(bearer: String, changes: AccountChanges): User {
    account("updateMe")
    user = user.copy(name = changes.name, locale = changes.locale)
    return user
  }

  override suspend fun deleteMe(bearer: String) = account("deleteMe")

  override suspend fun addFavorites(bearer: String, favorites: NewFavorites) {
    account("addFavorites ${favorites.gestures}")
    lists = lists.copy(favorites = (favorites.gestures + lists.favorites).distinct())
  }

  override suspend fun removeFavorite(bearer: String, slug: String) {
    account("removeFavorite $slug")
    lists = lists.copy(favorites = lists.favorites - slug)
  }

  override suspend fun lessons(bearer: String): Lessons {
    account("lessons")
    return lessons
  }

  override suspend fun lists(bearer: String): Lists {
    val answer = lists // as it was when the call came in
    account("lists")
    return answer
  }

  override suspend fun oldGuest(guest: OldGuest): OldFavorites {
    calls += "oldGuest"
    return onOldGuest(guest.guestId)
  }

  /** Doing it twice makes no doubles. */
  override suspend fun joinOldLists(bearer: String, guest: OldGuest) {
    account("joinOldLists ${guest.guestId}")
    val old =
      onOldGuest(guest.guestId).lists.map {
        MyList(it.name, it.name, it.notes, it.gestures, updatedAt = "2026")
      }
    lists = lists.copy(lists = (old + lists.lists).distinctBy { it.id })
  }

  override suspend fun createList(bearer: String, list: ListChanges): MyList {
    account("createList")
    val new = MyList("new", list.name.orEmpty(), gestures = emptyList(), updatedAt = "2026")
    lists = lists.copy(lists = lists.lists + new)
    return new
  }

  override suspend fun updateList(bearer: String, id: String, changes: ListChanges): MyList {
    account("updateList ${changes.gestures}")
    return change(id) {
      it.copy(name = changes.name ?: it.name, gestures = changes.gestures ?: it.gestures)
    }
  }

  override suspend fun deleteList(bearer: String, id: String) = account("deleteList")

  override suspend fun addToList(bearer: String, id: String, slug: String): MyList {
    account("addToList")
    return change(id) { it.copy(gestures = it.gestures + slug) }
  }

  override suspend fun removeFromList(bearer: String, id: String, slug: String): MyList {
    account("removeFromList")
    return change(id) { it.copy(gestures = it.gestures - slug) }
  }

  override suspend fun shareList(bearer: String, id: String): MyList {
    account("shareList")
    return change(id) { it.copy(shareUrl = "https://example.com/lists/link") }
  }

  override suspend fun stopSharing(bearer: String, id: String): MyList {
    account("stopSharing")
    return change(id) { it.copy(shareUrl = null) }
  }
}
