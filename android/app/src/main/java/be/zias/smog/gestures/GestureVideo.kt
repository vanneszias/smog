package be.zias.smog.gestures

import androidx.annotation.OptIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.compose.ContentFrame
import be.zias.smog.R
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.delay

/**
 * Loops without sound. The player only lives while the app is visible. [atEnd] lies over the end of
 * each loop. [findNewUrl] runs when the video does not load. When it finds one, this gets the new
 * [videoUrl]. Otherwise there is an error, and [onRetry] runs when someone taps "try again".
 */
@OptIn(UnstableApi::class)
@Composable
fun GestureVideo(
  videoUrl: String,
  gestureName: String,
  findNewUrl: suspend () -> Boolean,
  onRetry: () -> Unit,
  atEnd: (@Composable () -> Unit)?,
) {
  val context = LocalContext.current
  val description = stringResource(R.string.video_description, gestureName)
  // Resizing keeps the player. This brings the position back when Android rebuilds the screen.
  var position by rememberSaveable(videoUrl) { mutableLongStateOf(0L) }
  var player by remember { mutableStateOf<Player?>(null) }
  var failed by remember(videoUrl) { mutableStateOf(false) }
  var showsError by remember(videoUrl) { mutableStateOf(false) }
  var playing by remember { mutableStateOf(false) }
  var showsEnd by remember(videoUrl) { mutableStateOf(false) }

  LifecycleStartEffect(videoUrl) {
    val exoPlayer =
      ExoPlayer.Builder(context).build().apply {
        addListener(
          object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
              failed = true
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
              playing = isPlaying
            }
          }
        )
        setMediaItem(MediaItem.fromUri(videoUrl), position)
        repeatMode = Player.REPEAT_MODE_ONE
        trackSelectionParameters =
          trackSelectionParameters
            .buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, true)
            .build()
        playWhenReady = true
        prepare()
      }
    failed = false
    showsError = false
    player = exoPlayer
    onStopOrDispose {
      position = exoPlayer.currentPosition
      player = null
      playing = false
      exoPlayer.release()
    }
  }

  LaunchedEffect(videoUrl, failed) { if (failed) showsError = !findNewUrl() }

  // The player does not tell where it is, so we look. Only while it plays.
  val watched = player.takeIf { playing && atEnd != null }
  LaunchedEffect(watched) {
    while (watched != null) {
      showsEnd = isAtEnd(watched.currentPosition, watched.duration)
      delay(250.milliseconds)
    }
  }

  if (showsError) {
    ErrorMessage(stringResource(R.string.video_error)) {
      onRetry()
      failed = false
      showsError = false
      player?.prepare()
    }
  } else {
    // The videos are portrait. All of it fits on the screen, also in landscape.
    val maxHeight = min(LocalWindowInfo.current.containerDpSize.height * 0.7f, 560.dp)
    Box(Modifier.heightIn(max = maxHeight).aspectRatio(3f / 4f)) {
      ContentFrame(player, Modifier.fillMaxSize().semantics { contentDescription = description })
      if (atEnd != null && showsEnd) {
        // Only to look at. TalkBack would find it again every loop, and the screen has it as text.
        Surface(Modifier.fillMaxWidth().clearAndSetSemantics {}) { atEnd() }
      }
    }
  }
}
