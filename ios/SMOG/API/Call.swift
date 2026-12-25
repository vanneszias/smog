import Foundation

/// One question to the server. See `api/openapi.json`.
struct Call {
  var method = "GET"
  let path: String
  var query: [URLQueryItem] = []
  var body: Body?
  var cachePolicy = URLRequest.CachePolicy.useProtocolCachePolicy

  /// Every field we ever send. Empty ones are left out.
  struct Body: Encodable {
    var email: String?
    var code: String?
    var verifier: String?
    var locale: String?
    var name: String?
    var notes: String?
    var gestures: [String]?
    var guestId: String?
  }
}

// Gestures
extension Call {
  private static var locale: URLQueryItem { URLQueryItem(name: "locale", value: API.locale) }

  /// Always asks the server. It answers with a small 304 when nothing changed.
  static var gestures: Call {
    Call(path: "gestures", query: [locale], cachePolicy: .reloadRevalidatingCacheData)
  }

  /// Takes a slug or an old id.
  static func gesture(_ slug: String) -> Call {
    Call(path: "gestures/\(slug)", query: [locale])
  }

  static func search(_ text: String) -> Call {
    Call(path: "search", query: [URLQueryItem(name: "q", value: text), locale])
  }

  static func sharedList(_ token: String) -> Call { Call(path: "shared-lists/\(token)") }
}

// Account
extension Call {
  static func sendCode(email: String) -> Call {
    Call(method: "POST", path: "sign-in/code", body: Body(email: email, locale: API.locale))
  }

  static func signIn(email: String, code: String) -> Call {
    Call(method: "POST", path: "sign-in", body: Body(email: email, code: code, locale: API.locale))
  }

  static func webSignIn(code: String, verifier: String) -> Call {
    Call(method: "POST", path: "sign-in/app", body: Body(code: code, verifier: verifier))
  }

  static var signOut: Call { Call(method: "POST", path: "sign-out") }
  static var me: Call { Call(path: "me") }

  static func updateMe(name: String, locale: String) -> Call {
    Call(method: "PATCH", path: "me", body: Body(locale: locale, name: name))
  }

  static var deleteMe: Call { Call(method: "DELETE", path: "me") }
}

// From the old app
extension Call {
  static func oldGuest(_ id: String) -> Call {
    Call(method: "POST", path: "guest", body: Body(guestId: id))
  }

  /// Copies the lists into the account. Asking twice is fine.
  static func joinOldLists(_ id: String) -> Call {
    Call(method: "POST", path: "guest/lists", body: Body(guestId: id))
  }
}

// Favorites and lists
extension Call {
  static var lists: Call { Call(path: "lists") }
  /// Only for teachers and admins.
  static var lessons: Call { Call(path: "lessons") }

  /// The newest first.
  static func addFavorites(_ slugs: [String]) -> Call {
    Call(method: "POST", path: "favorites", body: Body(gestures: slugs))
  }

  static func removeFavorite(_ slug: String) -> Call {
    Call(method: "DELETE", path: "favorites/\(slug)")
  }

  static func createList(name: String, notes: String) -> Call {
    Call(method: "POST", path: "lists", body: Body(name: name, notes: notes))
  }

  static func updateList(_ id: String, name: String, notes: String) -> Call {
    Call(method: "PATCH", path: "lists/\(id)", body: Body(name: name, notes: notes))
  }

  static func reorderList(_ id: String, _ slugs: [String]) -> Call {
    Call(method: "PATCH", path: "lists/\(id)", body: Body(gestures: slugs))
  }

  static func deleteList(_ id: String) -> Call { Call(method: "DELETE", path: "lists/\(id)") }

  static func addToList(_ id: String, _ slug: String) -> Call {
    Call(method: "PUT", path: "lists/\(id)/gestures/\(slug)")
  }

  static func removeFromList(_ id: String, _ slug: String) -> Call {
    Call(method: "DELETE", path: "lists/\(id)/gestures/\(slug)")
  }

  static func shareList(_ id: String) -> Call { Call(method: "POST", path: "lists/\(id)/share") }
  static func stopSharing(_ id: String) -> Call {
    Call(method: "DELETE", path: "lists/\(id)/share")
  }
}
