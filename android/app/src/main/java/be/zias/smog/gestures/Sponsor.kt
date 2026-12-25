package be.zias.smog.gestures

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import be.zias.smog.R

/** The last 4 seconds, or the last half of a short video. In milliseconds. */
fun isAtEnd(position: Long, duration: Long): Boolean =
  // The duration is negative while the player does not know it.
  duration > 0 && position >= duration - minOf(4_000, duration / 2)

@Composable
fun SponsorCredit(name: String, logo: Bitmap?) {
  Column {
    Text(
      buildAnnotatedString {
        append(stringResource(R.string.sponsored_by))
        append(" ")
        withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(name) }
      }
    )
    // No description: the name is right above it.
    logo?.let { Image(it.asImageBitmap(), contentDescription = null, Modifier.height(48.dp)) }
  }
}
