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

nonisolated struct APIError: Decodable, Error {
  let code: String
  let message: String
}
