import Foundation

/// The only place with the addresses.
enum API {
  /// Start the app with `-smogApi http://localhost:5173` to use another server.
  static let base =
    UserDefaults.standard.string(forKey: "smogApi").flatMap(URL.init(string:))
    ?? URL(string: "https://smog-web-staging.zias.workers.dev")!

  /// The site in shared links. The release uses https://app.smog.vlaanderen
  static let site = URL(string: "https://smog-web-staging.zias.workers.dev")!

  /// Sponsoring happens on the site, never in the app.
  static func sponsorPage(for gesture: Gesture) -> URL {
    site.appending(path: "sponsor")
      .appending(queryItems: [URLQueryItem(name: "gesture", value: gesture.slug)])
  }

  static let courses = URL(string: "https://smog.vlaanderen/volg-een-cursus")!

  static let privacy = site.appending(path: "privacy")
  static let terms = site.appending(path: "terms")

  /// nl, en or fr: the language the app itself shows. Falls back to nl.
  static var locale: String {
    Bundle.main.preferredLocalizations.first ?? "nl"
  }

  /// Gives the answer, or throws an `APIError` when the server says no.
  static func send(_ call: Call, token: String? = nil) async throws -> Data {
    var request = URLRequest(
      url: base.appending(path: "api/\(call.path)").appending(queryItems: call.query),
      cachePolicy: call.cachePolicy)
    request.httpMethod = call.method
    if let token {
      request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    }
    if let body = call.body {
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONEncoder().encode(body)
    }
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let status = (response as? HTTPURLResponse)?.statusCode, 200..<300 ~= status else {
      throw (try? JSONDecoder().decode(APIError.self, from: data))
        ?? URLError(.badServerResponse)
    }
    return data
  }

  static func get<T: Decodable>(_ call: Call) async throws -> T {
    try JSONDecoder().decode(T.self, from: await send(call))
  }
}
