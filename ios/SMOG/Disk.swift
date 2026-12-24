import Foundation

/// Small JSON files, for reading offline.
enum Disk {
  /// A missing, broken or old file gives nil.
  static func read<T: Decodable>(_ file: URL) -> T? {
    guard let data = try? Data(contentsOf: file) else { return nil }
    return try? JSONDecoder().decode(T.self, from: data)
  }

  /// Without a backup, nothing in the folder of the file goes in backups.
  static func write(_ value: some Encodable, to file: URL, backup: Bool = false) throws {
    var folder = file.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    if !backup {
      var noBackup = URLResourceValues()
      noBackup.isExcludedFromBackup = true
      try folder.setResourceValues(noBackup)
    }
    try JSONEncoder().encode(value).write(to: file, options: .atomic)
  }
}
