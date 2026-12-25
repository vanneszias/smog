import CryptoKit
import Foundation

/// Signing in with Apple or Google, on a page of our site. That page ends on a `smog://sign-in` link
/// with a code. The code only works together with the verifier, and only this app knows that.
/// Never log one of the two.
struct WebSignIn {
  enum Provider: String {
    case apple, google
  }

  /// Something went wrong there. The person can try again.
  struct Failed: Error {}

  let verifier: String

  init(verifier: String = Data((0..<32).map { _ in .random(in: .min ... .max) }).base64URL) {
    self.verifier = verifier
  }

  var challenge: String { Data(SHA256.hash(data: Data(verifier.utf8))).base64URL }

  func page(_ provider: Provider) -> URL {
    API.base.appending(path: "sign-in/app/\(provider.rawValue)").appending(queryItems: [
      URLQueryItem(name: "challenge", value: challenge),
      URLQueryItem(name: "locale", value: API.locale),
    ])
  }

  /// The code in `smog://sign-in?code=`. With `?error=` it throws.
  static func code(in link: URL) throws -> String {
    let query = URLComponents(url: link, resolvingAgainstBaseURL: false)?.queryItems ?? []
    func value(_ name: String) -> String? { query.first { $0.name == name }?.value }
    guard link.scheme == "smog", link.host() == "sign-in" else { throw Failed() }
    if value("error") == "cancelled" { throw CancellationError() }
    guard value("error") == nil, let code = value("code"), !code.isEmpty else { throw Failed() }
    return code
  }
}

extension Data {
  /// Without padding, so it fits in a link.
  fileprivate var base64URL: String {
    base64EncodedString()
      .replacing("+", with: "-").replacing("/", with: "_").replacing("=", with: "")
  }
}
