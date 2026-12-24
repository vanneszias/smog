nonisolated struct Health: Decodable {
  let ok: Bool
}

/// The server leaves out empty fields, so those are optional.
nonisolated struct Gesture: Decodable {
  let slug: String
  let name: String
  let description: String?
  let keywords: [String]?
  let playbackId: String?
}

nonisolated struct APIError: Decodable, Error {
  let code: String
  let message: String
}
