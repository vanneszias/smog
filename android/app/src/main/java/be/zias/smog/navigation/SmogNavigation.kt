package be.zias.smog.navigation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Icon
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfoV2
import androidx.compose.material3.adaptive.layout.calculatePaneScaffoldDirective
import androidx.compose.material3.adaptive.navigation.BackNavigationBehavior
import androidx.compose.material3.adaptive.navigation3.ListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigation3.rememberListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import be.zias.smog.R
import be.zias.smog.account.AccountScreen
import be.zias.smog.account.AccountViewModel
import be.zias.smog.account.SignInScreen
import be.zias.smog.data.Gesture
import be.zias.smog.data.SharedList
import be.zias.smog.favorites.FavoritesScreen
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.Centered
import be.zias.smog.gestures.GestureScreen
import be.zias.smog.gestures.GesturesScreen
import be.zias.smog.gestures.LinkedGestureScreen
import be.zias.smog.gestures.LinkedGestureViewModel
import be.zias.smog.gestures.SearchScreen
import be.zias.smog.gestures.SearchViewModel
import be.zias.smog.lists.LessonScreen
import be.zias.smog.lists.ListScreen
import be.zias.smog.lists.ListsScreen
import be.zias.smog.lists.OldListScreen
import be.zias.smog.lists.SharedListScreen
import be.zias.smog.lists.SharedListViewModel
import kotlinx.coroutines.flow.collectLatest
import kotlinx.serialization.Serializable

/** The places in the bar or rail. Each one remembers where you were. */
enum class Place(@StringRes val label: Int, @DrawableRes val icon: Int) {
  Gestures(R.string.nav_gestures, R.drawable.ic_gestures),
  Search(R.string.nav_search, R.drawable.ic_search),
  Favorites(R.string.nav_favorites, R.drawable.ic_favorites),
  Lists(R.string.nav_lists, R.drawable.ic_lists),
  Account(R.string.account, R.drawable.ic_account),
}

/** The first screen of a place. */
@Serializable private data class PlaceKey(val place: Place) : NavKey

@Serializable private data class MyListKey(val id: String) : NavKey

@Serializable private data class LessonKey(val id: String) : NavKey

@Serializable private data class SharedListKey(val token: String) : NavKey

/** Holds the whole list, because it has no id. */
@Serializable private data class OldListKey(val list: SharedList) : NavKey

@Serializable private data object SignInKey : NavKey

/**
 * Holds the whole gesture, so the page needs no request and survives when Android stops us. On a
 * wide window it shows next to the list with the same [scene].
 */
@Serializable private data class GestureKey(val scene: String, val gesture: Gesture) : NavKey

@Serializable private data class LinkedGestureKey(val slugOrOldId: String) : NavKey

/** [link] is what someone just opened from outside the app. */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
fun SmogNavigation(
  catalogue: CatalogueViewModel,
  search: SearchViewModel,
  account: AccountViewModel,
  newLinkedGesture: (slugOrOldId: String) -> LinkedGestureViewModel,
  newSharedList: (token: String) -> SharedListViewModel,
  link: Link?,
  onLinkOpened: () -> Unit,
) {
  val locale = stringResource(R.string.content_locale)
  LifecycleStartEffect(catalogue, locale) {
    catalogue.show(locale)
    onStopOrDispose {}
  }
  LifecycleStartEffect(account) {
    account.refresh()
    onStopOrDispose {}
  }

  var place by rememberSaveable { mutableStateOf(Place.Gestures) }
  val stacks = Place.entries.associateWith { rememberNavBackStack(PlaceKey(it)) }

  fun open(scene: String, gesture: Gesture) {
    val stack = stacks.getValue(place)
    // Next to the list, another gesture takes the place of the open one.
    stack.removeAll { it is GestureKey || it is LinkedGestureKey }
    stack.add(GestureKey(scene, gesture))
  }

  fun signIn() {
    val stack = stacks.getValue(place)
    if (SignInKey !in stack) stack.add(SignInKey)
  }

  fun back() {
    val stack = stacks.getValue(place)
    if (stack.size > 1) stack.removeLastOrNull() else place = Place.Gestures
  }

  val lists = stacks.getValue(Place.Lists)

  fun openList(key: NavKey) {
    if (key !in lists) lists.add(key)
  }

  // A gesture can be open next to the list. It closes too.
  fun closeList(key: NavKey) {
    while (key in lists) lists.removeLastOrNull()
  }

  LaunchedEffect(link) {
    val (to, key) =
      when (link) {
        null -> return@LaunchedEffect
        is Link.SignIn -> {
          account.finishSignIn(link) {
            // The app may have started again. Then show how it went.
            if (SignInKey !in stacks.getValue(place)) place = Place.Account
          }
          return@LaunchedEffect onLinkOpened()
        }
        is Link.Gesture -> Place.Gestures to LinkedGestureKey(link.slugOrOldId)
        is Link.SharedList -> Place.Lists to SharedListKey(link.token)
      }
    val stack = stacks.getValue(to)
    stack.removeAll { it !is PlaceKey }
    stack.add(key)
    place = to
    onLinkOpened()
  }

  val mine by account.state.collectAsStateWithLifecycle()
  val signedIn = mine.account != null
  LaunchedEffect(mine.ready, signedIn) {
    if (!mine.ready) return@LaunchedEffect
    if (signedIn) {
      stacks.values.forEach { stack -> stack.removeAll { it is SignInKey } }
      lists.filterIsInstance<OldListKey>().forEach(::closeList) // They go to the account.
    } else if (lists.any { it is MyListKey || it is LessonKey }) {
      lists.removeAll { it !is PlaceKey }
    }
  }

  val directive = calculatePaneScaffoldDirective(currentWindowAdaptiveInfoV2())
  val listIsVisible by rememberUpdatedState(directive.maxHorizontalPartitions > 1)
  // A list, with a hint next to it on a wide window until someone picks one.
  fun listPane(scene: String, @StringRes hint: Int = R.string.choose_gesture) =
    ListDetailSceneStrategy.listPane(scene) { Centered { Text(stringResource(hint)) } }

  val entries =
    entryProvider<NavKey> {
      entry<PlaceKey>(
        metadata = { (place) ->
          when (place) {
            Place.Account -> emptyMap()
            Place.Lists -> listPane(place.name, R.string.choose_list)
            else -> listPane(place.name)
          }
        }
      ) { (place) ->
        val openGesture = { gesture: Gesture -> open(place.name, gesture) }
        when (place) {
          Place.Gestures -> GesturesScreen(catalogue, openGesture)
          Place.Search -> SearchScreen(search, openGesture)
          Place.Favorites -> FavoritesScreen(catalogue, account, openGesture, ::signIn)
          Place.Lists ->
            ListsScreen(
              account,
              catalogue,
              onOpen = { openList(MyListKey(it)) },
              onOpenLesson = { openList(LessonKey(it)) },
              onOpenOld = { openList(OldListKey(it)) },
              ::signIn,
            )
          Place.Account -> AccountScreen(account)
        }
      }
      entry<MyListKey>(metadata = { (id) -> listPane(id) }) { key ->
        val onOpen = { gesture: Gesture -> open(key.id, gesture) }
        ListScreen(key.id, catalogue, account, onOpen, onBack = { closeList(key) })
      }
      entry<LessonKey>(metadata = { (id) -> listPane(id) }) { key ->
        val onOpen = { gesture: Gesture -> open(key.id, gesture) }
        LessonScreen(key.id, catalogue, account, onOpen, onBack = { closeList(key) })
      }
      entry<OldListKey>(metadata = { (list) -> listPane(list.name) }) { key ->
        val onOpen = { gesture: Gesture -> open(key.list.name, gesture) }
        OldListScreen(key.list, catalogue, onOpen, onBack = { closeList(key) })
      }
      entry<SharedListKey>(metadata = { (token) -> listPane(token) }) { key ->
        val viewModel = viewModel(key = key.token) { newSharedList(key.token) }
        val onOpen = { gesture: Gesture -> open(key.token, gesture) }
        SharedListScreen(viewModel, catalogue, onOpen, onBack = { closeList(key) })
      }
      entry<LinkedGestureKey>(
        metadata = { ListDetailSceneStrategy.detailPane(Place.Gestures.name) }
      ) { (id) ->
        // A shared list has its token as key. This one is never the same.
        val viewModel = viewModel(key = "gestures/$id") { newLinkedGesture(id) }
        LinkedGestureScreen(id, viewModel, catalogue, account, showBack = !listIsVisible, ::back)
      }
      entry<SignInKey> { SignInScreen(account, ::back) }
      entry<GestureKey>(metadata = { key -> ListDetailSceneStrategy.detailPane(key.scene) }) { key
        ->
        GestureScreen(key.gesture, catalogue, account, showBack = !listIsVisible, ::back)
      }
    }
  val pages = stacks.mapValues { (_, stack) ->
    rememberDecoratedNavEntries(
      stack,
      listOf(rememberSaveableStateHolderNavEntryDecorator()),
      entries,
    )
  }

  NavigationSuiteScaffold(
    navigationSuiteItems = {
      Place.entries.forEach {
        item(
          selected = it == place,
          onClick = {
            // Tapping the place you are in goes back to its first screen.
            if (it == place) stacks.getValue(it).removeAll { key -> key !is PlaceKey }
            place = it
          },
          icon = { Icon(painterResource(it.icon), contentDescription = null) },
          label = { Text(stringResource(it.label)) },
        )
      }
    }
  ) {
    Box {
      NavDisplay(
        // Back from another place goes to Gestures. Back from Gestures leaves the app.
        entries = setOf(Place.Gestures, place).flatMap(pages::getValue),
        sceneStrategies =
          listOf(
            rememberListDetailSceneStrategy(
              backNavigationBehavior = BackNavigationBehavior.PopLatest,
              directive = directive,
            )
          ),
        onBack = ::back,
      )
      Notices(account, Modifier.align(Alignment.BottomCenter))
    }
  }
}

/** A new text takes the place of the old one. */
@Composable
private fun Notices(viewModel: AccountViewModel, modifier: Modifier) {
  val snackbar = remember { SnackbarHostState() }
  val resources by rememberUpdatedState(LocalResources.current)
  LaunchedEffect(viewModel) {
    viewModel.notices.collectLatest {
      snackbar.showSnackbar(resources.getString(it.text, *it.args.toTypedArray()))
    }
  }
  SnackbarHost(snackbar, modifier.safeDrawingPadding())
}
