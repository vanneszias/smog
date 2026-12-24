import Foundation

nonisolated struct Health: Decodable {
  let ok: Bool
}

/// The server leaves out empty fields, so those are optional.
nonisolated struct Gesture: Codable, Hashable, Identifiable {
  let slug: String
  let name: String
  let description: String?
  let keywords: [String]
  /// Category slugs.
  let categories: [String]
  let playbackId: String

  var id: String { slug }
}

nonisolated struct Category: Codable, Hashable, Identifiable {
  let slug: String
  let name: String

  var id: String { slug }
}

nonisolated struct GestureList: Codable, Equatable {
  let gestures: [Gesture]
  let categories: [Category]
}

nonisolated struct SearchResults: Decodable {
  let gestures: [Gesture]
}

nonisolated struct User: Codable, Hashable {
  let email: String
  let name: String?
  let locale: String
  let role: String
}

nonisolated struct SignedIn: Decodable {
  let token: String
  let user: User
}

/// `List` is already a SwiftUI view.
nonisolated struct MyList: Codable, Hashable, Identifiable {
  let id: String
  let name: String
  let notes: String?
  /// Slugs, in order.
  var gestures: [String]
  let shareUrl: URL?
  /// Always written the same way, so the text also sorts by time.
  let updatedAt: String
}

nonisolated struct MyLists: Codable, Equatable {
  /// Slugs, the newest first.
  var favorites: [String] = []
  /// The newest change first.
  var lists: [MyList] = []
}

nonisolated struct SharedList: Decodable {
  let name: String
  let notes: String?
  let gestures: [String]
}

nonisolated struct APIError: Decodable, Error {
  let code: String
  let message: String
}
