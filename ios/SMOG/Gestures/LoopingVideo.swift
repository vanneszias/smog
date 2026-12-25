import AVKit
import SwiftUI

/// Plays without sound, again and again. At the end it shows the sponsor. Shows a message when the video does not load.
struct LoopingVideo: View {
  let gesture: Gesture

  @State private var player: AVPlayer?
  @State private var showsSponsor = false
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
        // Not in the player's own overlay: VoiceOver reads that, also when it is hidden.
        .overlay(alignment: .top) { sponsorCard }
    }
  }

  /// Always there but see-through, so the logo loads only once. Taps go to the video.
  @ViewBuilder private var sponsorCard: some View {
    if let sponsor = gesture.sponsor {
      SponsorCredit(sponsor: sponsor)
        .padding(8)
        .frame(maxWidth: .infinity)
        .background(.background)
        .opacity(showsSponsor ? 1 : 0)
        .allowsHitTesting(false)
        // Only to look at: the screen also says it in text.
        .accessibilityHidden(true)
    }
  }

  private func play() async {
    let url = URL(string: "https://stream.mux.com")!.appending(path: "\(gesture.playbackId).m3u8")
    let asset = AVURLAsset(url: url)
    let duration: Double
    do {
      // The length comes from the server, so this fails when there is no internet.
      duration = try await asset.load(.duration).seconds
    } catch {
      failed = !Task.isCancelled
      return
    }
    let player = AVPlayer(playerItem: AVPlayerItem(asset: asset))
    player.isMuted = true
    player.actionAtItemEnd = .none
    player.preventsDisplaySleepDuringVideoPlayback = false
    self.player = player
    let observer = gesture.sponsor.map { _ in watchForEnd(of: player, duration: duration) }
    defer {
      if let observer { player.removeTimeObserver(observer) }
      showsSponsor = false
    }
    player.play()
    let ends = NotificationCenter.default.notifications(
      named: AVPlayerItem.didPlayToEndTimeNotification, object: player.currentItem)
    for await _ in ends {
      await player.seek(to: .zero)
    }
    player.pause()
  }

  /// Only runs when the time changes, so not while the video is paused.
  private func watchForEnd(of player: AVPlayer, duration: Double) -> Any {
    let interval = CMTime(value: 1, timescale: 4)
    return player.addPeriodicTimeObserver(forInterval: interval, queue: .main) { time in
      MainActor.assumeIsolated {
        let atEnd = isAtEnd(time.seconds, of: duration)
        if showsSponsor != atEnd { showsSponsor = atEnd }
      }
    }
  }
}

/// The last 4 seconds, or the last half of a short video. The site does the same.
nonisolated func isAtEnd(_ time: Double, of duration: Double) -> Bool {
  time >= duration - min(4, duration / 2)
}
