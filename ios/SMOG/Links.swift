import Foundation

/// A link to a list: {site}/lists/<token> or smog://lists/<token>
struct SharedLink: Hashable {
  let token: String

  init?(_ url: URL) {
    guard let token = url.last(on: "lists") else { return nil }
    self.token = token
  }
}

/// A link to a gesture: {site}/gestures/<slug> or smog://gestures/<slug>
struct GestureLink: Hashable {
  /// Printed QR codes and old links have an old id here. The server knows both.
  let slug: String

  init?(_ url: URL) {
    guard let slug = url.last(on: "gestures") else { return nil }
    self.slug = slug
  }
}

extension URL {
  /// What comes after the page, when that is the only thing.
  fileprivate func last(on page: String) -> String? {
    // In smog://lists/abc the word lists is the host.
    let host = scheme == "smog" ? [host() ?? "/"] : []
    let parts = (host + pathComponents).filter { $0 != "/" }
    return parts.count == 2 && parts[0] == page ? parts[1] : nil
  }
}
