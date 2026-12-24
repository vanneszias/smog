import AVKit
import SwiftUI

/// Plays without sound, again and again. Shows a message when the video does not load.
struct LoopingVideo: View {
  let gesture: Gesture

  @State private var player: AVPlayer?
  @State private var failed = false
  @State private var attempt = 0

  var body: some View {
    // The stack keeps the task alive when the content changes.
    ZStack { content }
      .frame(maxWidth: .infinity)
      .task(id: attempt) { await play() }
  }

  @ViewBuilder private var content: some View {
    if failed {
      FailedView(title: "De video laadt niet") {
        failed = false
        attempt += 1
      }
    } else {
      VideoPlayer(player: player)
        // The videos are portrait. All of it fits on the screen, also in landscape.
        .aspectRatio(3 / 4, contentMode: .fit)
        .containerRelativeFrame(.vertical) { height, _ in min(height * 0.7, 560) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Video van het gebaar \(gesture.name)")
    }
  }

  private func play() async {
    let url = URL(string: "https://stream.mux.com")!.appending(path: "\(gesture.playbackId).m3u8")
    let asset = AVURLAsset(url: url)
    do {
      // The length comes from the server, so this fails when there is no internet.
      _ = try await asset.load(.duration)
    } catch {
      failed = !Task.isCancelled
      return
    }
    let player = AVPlayer(playerItem: AVPlayerItem(asset: asset))
    player.isMuted = true
    player.actionAtItemEnd = .none
    player.preventsDisplaySleepDuringVideoPlayback = false
    self.player = player
    player.play()
    let ends = NotificationCenter.default.notifications(
      named: AVPlayerItem.didPlayToEndTimeNotification, object: player.currentItem)
    for await _ in ends {
      await player.seek(to: .zero)
    }
    player.pause()
  }
}
