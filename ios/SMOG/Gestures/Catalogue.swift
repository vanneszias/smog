import Foundation
import Observation

/// Every gesture. Shows the copy on disk at once, then asks the server for a new one.
@Observable
final class Catalogue {
  private(set) var list: GestureList?
  private(set) var failed = false

  @ObservationIgnored private var refreshed = Date.distantPast
  private let file: URL

  /// One file per language.
  init(
    file: URL = .applicationSupportDirectory.appending(path: "SMOG/catalogue/\(API.locale).json")
  ) {
    self.file = file
    list = Disk.read(file)
  }

  func refreshIfOld() async {
    if refreshed.distance(to: .now) > 60 * 60 { await refresh() }
  }

  func refresh() async {
    failed = false
    do {
      let new = try await API.get(.gestures) as GestureList
      list = new
      refreshed = .now
      try? Disk.write(new, to: file)
    } catch {
      // Cancelled means the app went away or started a new refresh.
      if !Task.isCancelled { failed = true }
    }
  }

  /// Another address for the video of this gesture. Nil when we know no other.
  func newVideo(for gesture: Gesture) -> URL? {
    find([gesture.slug]).first.map(\.videoUrl).flatMap { $0 == gesture.videoUrl ? nil : $0 }
  }

  /// How many gestures of a list we can show. Before the gestures are here we count them all.
  func count(_ slugs: [String]) -> Int {
    guard let list else { return slugs.count }
    let known = Set(list.gestures.map(\.slug))
    return slugs.count { known.contains($0) }
  }

  /// The gestures of a list, in the same order. Skips what we do not know.
  func find(_ slugs: [String]) -> [Gesture] {
    slugs.compactMap { slug in list?.gestures.first { $0.slug == slug } }
  }
}
