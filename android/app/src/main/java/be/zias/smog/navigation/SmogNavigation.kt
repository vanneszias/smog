package be.zias.smog.navigation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfoV2
import androidx.compose.material3.adaptive.layout.calculatePaneScaffoldDirective
import androidx.compose.material3.adaptive.navigation.BackNavigationBehavior
import androidx.compose.material3.adaptive.navigation3.ListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigation3.rememberListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import be.zias.smog.R
import be.zias.smog.data.Gesture
import be.zias.smog.gestures.CatalogueViewModel
import be.zias.smog.gestures.Centered
import be.zias.smog.gestures.GestureScreen
import be.zias.smog.gestures.GesturesScreen
import be.zias.smog.gestures.SearchScreen
import be.zias.smog.gestures.SearchViewModel
import kotlinx.serialization.Serializable

/** The places in the bar or rail. Each one remembers where you were. */
enum class Place(@StringRes val label: Int, @DrawableRes val icon: Int) {
  Gestures(R.string.nav_gestures, R.drawable.ic_gestures),
  Search(R.string.nav_search, R.drawable.ic_search),
}

@Serializable private data class ListKey(val place: Place) : NavKey

/** Holds the whole gesture, so the page needs no request and survives when Android stops us. */
@Serializable private data class GestureKey(val place: Place, val gesture: Gesture) : NavKey

@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
fun SmogNavigation(catalogue: CatalogueViewModel, search: SearchViewModel) {
  val locale = stringResource(R.string.content_locale)
  LifecycleStartEffect(catalogue, locale) {
    catalogue.show(locale)
    onStopOrDispose {}
  }

  var place by rememberSaveable { mutableStateOf(Place.Gestures) }
  val stacks = Place.entries.associateWith { rememberNavBackStack(ListKey(it)) }

  fun open(gesture: Gesture) {
    val stack = stacks.getValue(place)
    // Next to the list, another gesture takes the place of the open one.
    stack.removeAll { it is GestureKey }
    stack.add(GestureKey(place, gesture))
  }

  fun back() {
    val stack = stacks.getValue(place)
    if (stack.size > 1) stack.removeLastOrNull() else place = Place.Gestures
  }

  val directive = calculatePaneScaffoldDirective(currentWindowAdaptiveInfoV2())
  val listIsVisible by rememberUpdatedState(directive.maxHorizontalPartitions > 1)
  val entries =
    entryProvider<NavKey> {
      entry<ListKey>(
        metadata = { key ->
          ListDetailSceneStrategy.listPane(key.place) {
            Centered { Text(stringResource(R.string.choose_gesture)) }
          }
        }
      ) { key ->
        when (key.place) {
          Place.Gestures -> GesturesScreen(catalogue, ::open)
          Place.Search -> SearchScreen(search, ::open)
        }
      }
      entry<GestureKey>(metadata = { key -> ListDetailSceneStrategy.detailPane(key.place) }) { key
        ->
        GestureScreen(key.gesture, catalogue, showBack = !listIsVisible, ::back)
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
            // Tapping the place you are in goes back to its list.
            if (it == place) stacks.getValue(it).removeAll { key -> key is GestureKey }
            place = it
          },
          icon = { Icon(painterResource(it.icon), contentDescription = null) },
          label = { Text(stringResource(it.label)) },
        )
      }
    }
  ) {
    NavDisplay(
      // Back from Search goes to Gestures. Back from Gestures leaves the app.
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
  }
}
