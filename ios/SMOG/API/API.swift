import Foundation

enum API {
  /// The only place with the server address. Set `SMOG_API` to use another server.
  static let base =
    ProcessInfo.processInfo.environment["SMOG_API"].flatMap(URL.init(string:))
    ?? URL(string: "https://smog-web-staging.zias.workers.dev")!

  /// nl, en or fr: the language the app itself shows. Falls back to nl.
  static var locale: String {
    Bundle.main.preferredLocalizations.first ?? "nl"
  }

  static func health() async throws -> Health {
    try await get("health")
  }

  static func gesture(_ slug: String) async throws -> Gesture {
    try await get("gestures/\(slug)", query: [URLQueryItem(name: "locale", value: locale)])
  }

  private static func get<T: Decodable>(
    _ path: String, query: [URLQueryItem] = []
  ) async throws -> T {
    let url = base.appending(path: "api/\(path)").appending(queryItems: query)
    let (data, response) = try await URLSession.shared.data(from: url)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      throw (try? JSONDecoder().decode(APIError.self, from: data))
        ?? URLError(.badServerResponse)
    }
    return try JSONDecoder().decode(T.self, from: data)
  }
}
