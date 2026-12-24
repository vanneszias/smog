package be.zias.smog.gestures

import androidx.annotation.OptIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.compose.ContentFrame
import be.zias.smog.R

/** Loops without sound. The player only lives while the app is visible. */
@OptIn(UnstableApi::class)
@Composable
fun GestureVideo(playbackId: String, gestureName: String) {
  val context = LocalContext.current
  val description = stringResource(R.string.video_description, gestureName)
  // Resizing keeps the player. This brings the position back when Android rebuilds the screen.
  var position by rememberSaveable(playbackId) { mutableLongStateOf(0L) }
  var player by remember { mutableStateOf<Player?>(null) }
  var failed by remember(playbackId) { mutableStateOf(false) }

  LifecycleStartEffect(playbackId) {
    val exoPlayer =
      ExoPlayer.Builder(context).build().apply {
        addListener(
          object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
              failed = true
            }
          }
        )
        setMediaItem(MediaItem.fromUri("https://stream.mux.com/$playbackId.m3u8"), position)
        repeatMode = Player.REPEAT_MODE_ONE
        volume = 0f
        playWhenReady = true
        prepare()
      }
    failed = false
    player = exoPlayer
    onStopOrDispose {
      position = exoPlayer.currentPosition
      player = null
      exoPlayer.release()
    }
  }

  Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f), contentAlignment = Alignment.Center) {
    if (failed) {
      ErrorMessage(stringResource(R.string.video_error)) {
        failed = false
        player?.prepare()
      }
    } else {
      ContentFrame(
        player,
        Modifier.fillMaxSize().semantics { contentDescription = description },
      )
    }
  }
}
