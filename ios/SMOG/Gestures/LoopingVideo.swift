import AVKit
import SwiftUI

struct LoopingVideo: View {
  let playbackId: String

  @State private var player: AVPlayer?

  var body: some View {
    VideoPlayer(player: player)
      .task(id: playbackId) {
        let player = AVPlayer(url: URL(string: "https://stream.mux.com/\(playbackId).m3u8")!)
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
}
