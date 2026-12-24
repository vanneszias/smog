package be.zias.smog.gestures

import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import be.zias.smog.R

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TopBar(title: String? = null, onBack: (() -> Unit)? = null) {
  TopAppBar(
    title = { if (title != null) Text(title, Modifier.semantics { heading() }) },
    navigationIcon = {
      if (onBack != null) {
        IconButton(onBack) {
          Icon(painterResource(R.drawable.ic_back), stringResource(R.string.back))
        }
      }
    },
  )
}
