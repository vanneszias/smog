package be.zias.smog.gestures

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.ListItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import be.zias.smog.R
import be.zias.smog.data.Catalogue
import be.zias.smog.data.Category
import be.zias.smog.data.Gesture

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GesturesScreen(viewModel: CatalogueViewModel, onOpen: (Gesture) -> Unit) {
  val state by viewModel.state.collectAsStateWithLifecycle()

  Scaffold(
    topBar = {
      TopAppBar(title = { Text(stringResource(R.string.title), Modifier.semantics { heading() }) })
    }
  ) { padding ->
    Box(Modifier.padding(padding)) {
      val catalogue = state.catalogue
      when {
        catalogue != null ->
          PullToRefreshBox(state.refreshing, viewModel::refresh, Modifier.fillMaxSize()) {
            CatalogueList(catalogue, onOpen)
          }
        state.failed ->
          Centered { ErrorMessage(stringResource(R.string.gestures_error), viewModel::refresh) }
        else -> Loading()
      }
    }
  }
}

@Composable
private fun CatalogueList(catalogue: Catalogue, onOpen: (Gesture) -> Unit) {
  var slug by rememberSaveable { mutableStateOf<String?>(null) }
  // A category that no longer exists means all categories.
  val category = catalogue.categories.find { it.slug == slug }
  val gestures =
    remember(catalogue, category) {
      catalogue.gestures.filter { category == null || category.slug in it.categories }
    }
  // Another category starts at the top.
  val listState = rememberSaveable(category?.slug, saver = LazyListState.Saver) { LazyListState() }

  Column {
    CategoryMenu(catalogue.categories, category, onSelect = { slug = it?.slug })
    GestureList(gestures, listState, onOpen, intro = stringResource(R.string.intro))
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CategoryMenu(
  categories: List<Category>,
  selected: Category?,
  onSelect: (Category?) -> Unit,
) {
  var expanded by remember { mutableStateOf(false) }
  val all = stringResource(R.string.all_categories)

  ExposedDropdownMenuBox(
    expanded,
    onExpandedChange = { expanded = it },
    Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
  ) {
    OutlinedTextField(
      value = selected?.name ?: all,
      onValueChange = {},
      Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
      readOnly = true,
      singleLine = true,
      label = { Text(stringResource(R.string.category)) },
      trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
    )
    ExposedDropdownMenu(expanded, onDismissRequest = { expanded = false }) {
      (listOf(null) + categories).forEach { category ->
        DropdownMenuItem(
          text = { Text(category?.name ?: all) },
          onClick = {
            onSelect(category)
            expanded = false
          },
        )
      }
    }
  }
}

/** The list of gestures and the search results look the same. */
@Composable
fun GestureList(
  gestures: List<Gesture>,
  state: LazyListState,
  onOpen: (Gesture) -> Unit,
  intro: String? = null,
) {
  LazyColumn(Modifier.fillMaxSize(), state) {
    if (intro != null) item { Text(intro, Modifier.padding(16.dp)) }
    items(gestures) { gesture ->
      ListItem(
        headlineContent = { Text(gesture.name) },
        Modifier.clickable { onOpen(gesture) },
      )
    }
  }
}
