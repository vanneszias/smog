import CryptoKit
import Foundation

/// What the app before this one, up to 2.1.0, left on the phone. That was a React Native app.
/// Without an account it kept only a guest id here. The favorites and lists are on the server.
///
/// AsyncStorage 2.2.0 keeps small values in `manifest.json`. A value over 1024 characters is null
/// there, and has its own file: the MD5 of its key.
struct OldApp {
  private static let key = "@smog_guest_id"

  var folder = URL.applicationSupportDirectory
    .appending(path: "be.zias.smog/RCTAsyncLocalStorage_V1")

  private var manifest: URL { folder.appending(path: "manifest.json") }
  private var bigValue: URL {
    let hash = Insecure.MD5.hash(data: Data(Self.key.utf8))
    return folder.appending(path: hash.map { String(format: "%02x", $0) }.joined())
  }

  /// Nil for a new install, and for who had an account. It is a secret: never log it.
  var guestId: String? {
    let value = readManifest()?[Self.key]
    let id = value is NSNull ? try? String(contentsOf: bigValue, encoding: .utf8) : value as? String
    return id?.isEmpty == false ? id : nil
  }

  /// Leaves everything else as it is.
  func removeGuestId() throws {
    guard var values = readManifest(), let old = values.removeValue(forKey: Self.key) else {
      return
    }
    try JSONSerialization.data(withJSONObject: values).write(to: manifest, options: .atomic)
    if old is NSNull { try FileManager.default.removeItem(at: bigValue) }
  }

  private func readManifest() -> [String: Any]? {
    guard let data = try? Data(contentsOf: manifest) else { return nil }
    return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
  }
}
