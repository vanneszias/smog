package be.zias.smog.account

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier

/** Pull down to see what changed on another device. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PullForNews(viewModel: AccountViewModel, content: @Composable () -> Unit) {
  var refreshing by remember { mutableStateOf(false) }

  PullToRefreshBox(
    refreshing,
    onRefresh = {
      refreshing = true
      viewModel.refresh(onDone = { refreshing = false })
    },
    Modifier.fillMaxSize(),
  ) {
    content()
  }
}
