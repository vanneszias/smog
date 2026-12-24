import Foundation

/// The only place with the addresses.
enum API {
  /// Start the app with `-smogApi http://localhost:5173` to use another server.
  static let base =
    UserDefaults.standard.string(forKey: "smogApi").flatMap(URL.init(string:))
    ?? URL(string: "https://smog-web-staging.zias.workers.dev")!

  /// The site in shared links. The release uses https://app.smog.vlaanderen
  static let site = URL(string: "https://smog-web-staging.zias.workers.dev")!

  static let courses = URL(string: "https://smog.vlaanderen/volg-een-cursus")!

  /// nl, en or fr: the language the app itself shows. Falls back to nl.
  static var locale: String {
    Bundle.main.preferredLocalizations.first ?? "nl"
  }

  /// Always asks the server. It answers with a small 304 when nothing changed.
  static func gestures() async throws -> GestureList {
    try await get("gestures", cachePolicy: .reloadRevalidatingCacheData)
  }

  static func search(_ text: String) async throws -> SearchResults {
    try await get("search", query: [URLQueryItem(name: "q", value: text)])
  }

  private static func get<T: Decodable>(
    _ path: String, query: [URLQueryItem] = [],
    cachePolicy: URLRequest.CachePolicy = .useProtocolCachePolicy
  ) async throws -> T {
    let url = base.appending(path: "api/\(path)")
      .appending(queryItems: query + [URLQueryItem(name: "locale", value: locale)])
    let request = URLRequest(url: url, cachePolicy: cachePolicy)
    let (data, response) = try await URLSession.shared.data(for: request)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      throw (try? JSONDecoder().decode(APIError.self, from: data))
        ?? URLError(.badServerResponse)
    }
    return try JSONDecoder().decode(T.self, from: data)
  }
}
