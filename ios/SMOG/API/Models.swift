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
  /// One MP4. A new video gets a new address.
  let videoUrl: URL
  let sponsor: Sponsor?

  var id: String { slug }
}

nonisolated struct Sponsor: Codable, Hashable {
  let name: String
  /// Text, not a `URL`: one bad address must not break the whole catalogue.
  let logoUrl: String?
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
  /// user, teacher or admin. One we do not know counts as user.
  let role: String

  var isTeacher: Bool { ["teacher", "admin"].contains(role) }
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

/// A list that every teacher can see.
nonisolated struct Lesson: Codable, Hashable, Identifiable {
  let id: String
  let name: String
  let notes: String?
  /// Slugs, in order.
  let gestures: [String]
}

nonisolated struct Lessons: Decodable {
  /// The newest change first.
  let lessons: [Lesson]
}

/// A list someone made in the old app without an account.
nonisolated struct OldList: Codable, Hashable {
  let name: String
  let notes: String?
  /// Slugs, in order.
  let gestures: [String]
}

nonisolated struct OldGuestAnswer: Decodable {
  let favorites: [String]
  let lists: [OldList]
}

nonisolated struct APIError: Decodable, Error {
  let code: String
  let message: String
}
