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
    list = Self.read(file)
  }

  func refreshIfOld() async {
    if refreshed.distance(to: .now) > 60 * 60 { await refresh() }
  }

  func refresh() async {
    failed = false
    do {
      let new = try await API.gestures()
      list = new
      refreshed = .now
      try? Self.write(new, to: file)
    } catch {
      // Cancelled means the app went away or started a new refresh.
      if !Task.isCancelled { failed = true }
    }
  }

  /// A missing, broken or old file gives nil. The server then sends a new one.
  static func read(_ file: URL) -> GestureList? {
    guard let data = try? Data(contentsOf: file) else { return nil }
    return try? JSONDecoder().decode(GestureList.self, from: data)
  }

  static func write(_ list: GestureList, to file: URL) throws {
    var folder = file.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var noBackup = URLResourceValues()
    noBackup.isExcludedFromBackup = true
    try folder.setResourceValues(noBackup)
    try JSONEncoder().encode(list).write(to: file, options: .atomic)
  }
}
