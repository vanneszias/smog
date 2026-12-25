import AVKit
import SwiftUI

/// Plays without sound, again and again. At the end it shows the sponsor. Shows a message when the video does not load.
struct LoopingVideo: View {
  let gesture: Gesture

  @Environment(Catalogue.self) private var catalogue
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
    guard let (asset, duration) = await load() else {
      failed = !Task.isCancelled
      return
    }
    let player = AVQueuePlayer()
    player.isMuted = true
    player.preventsDisplaySleepDuringVideoPlayback = false
    // Has the next round ready before this one ends, so there is no wait in between.
    let looper = AVPlayerLooper(player: player, templateItem: AVPlayerItem(asset: asset))
    self.player = player
    let observer = gesture.sponsor.map { _ in watchForEnd(of: player, duration: duration) }
    player.play()
    // The looper does the work, until the screen closes.
    while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) }
    if let observer { player.removeTimeObserver(observer) }
    showsSponsor = false
    player.pause()
    looper.disableLooping()
  }

  /// A replaced video has a new address, and the old one stops working. So when it does not load,
  /// this asks for the gestures again and tries the new address. Once, so it never keeps asking.
  private func load() async -> (AVURLAsset, duration: Double)? {
    if let video = await load(gesture.videoUrl) { return video }
    if Task.isCancelled { return nil }
    await catalogue.refresh()
    guard let url = catalogue.newVideo(for: gesture) else { return nil }
    return await load(url)
  }

  /// The length comes from the server, so this fails when there is no internet or no video.
  private func load(_ url: URL) async -> (AVURLAsset, duration: Double)? {
    let asset = AVURLAsset(url: url)
    guard let duration = try? await asset.load(.duration) else { return nil }
    return (asset, duration.seconds)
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
