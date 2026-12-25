import Foundation
import Testing

@testable import SMOG

/// Signing in with Apple or Google.
struct WebSignInTests {
  private let server = FakeServer()
  private let account: Account

  init() {
    let folder = URL.temporaryDirectory.appending(path: "\(UUID())")
    var token: String?
    account = Account(
      folder: folder, oldApp: OldApp(folder: folder),
      tokens: TokenStore(read: { token }, write: { token = $0 })
    ) { [server] in try server.answer($0, $1) }
  }

  private func signIn(endsOn link: String) async throws {
    try await account.signIn(with: .apple) { _ in try #require(URL(string: link)) }
  }

  @Test func theChallengeOfRFC7636() {
    let attempt = WebSignIn(verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
    #expect(attempt.challenge == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
  }

  @Test func everyVerifierIsNewAndFitsInALink() {
    let verifiers = (0..<100).map { _ in WebSignIn().verifier }
    #expect(Set(verifiers).count == 100)
    #expect(verifiers.allSatisfy { $0.wholeMatch(of: /[A-Za-z0-9_-]{43}/) != nil })
  }

  @Test func opensOurPage() throws {
    let attempt = WebSignIn()
    let page = attempt.page(.google)
    #expect(page.path() == "/sign-in/app/google")
    #expect(page.query() == "challenge=\(attempt.challenge)&locale=\(API.locale)")
  }

  @Test func readsTheCode() throws {
    #expect(try WebSignIn.code(in: #require(URL(string: "smog://sign-in?code=a-_1"))) == "a-_1")
  }

  @Test(arguments: [
    "smog://sign-in?error=failed", "smog://sign-in?error=new", "smog://sign-in",
    "smog://sign-in?code=", "smog://sign-in?code=1&error=failed", "smog://lists/abc?code=1",
    "https://sign-in?code=1",
  ])
  func failsWithoutACode(link: String) async {
    await #expect(throws: WebSignIn.Failed.self) { try await signIn(endsOn: link) }
    #expect(server.calls.isEmpty)
    #expect(!account.isSignedIn)
  }

  @Test func cancelled() async {
    await #expect(throws: CancellationError.self) {
      try await signIn(endsOn: "smog://sign-in?error=cancelled")
    }
    #expect(server.calls.isEmpty)
  }

  @Test func bringsGuestFavoritesLikeTheEmailedCode() async throws {
    account.setFavorite("mama", true)
    account.showsSignIn = true
    var page: URL?
    try await account.signIn(with: .apple) {
      page = $0
      return try #require(URL(string: "smog://sign-in?code=abc"))
    }
    #expect(account.isSignedIn)
    #expect(!account.showsSignIn)
    // The secret that goes to the server belongs to the page we opened.
    let verifier = try #require(server.lastBody?.verifier)
    #expect(server.lastBody?.code == "abc")
    #expect(page?.query()?.contains(WebSignIn(verifier: verifier).challenge) == true)

    await account.refresh()
    #expect(server.sentGestures == ["mama"])
  }

  @Test func aWrongCodeIsAPlainFailure() async {
    server.broken = ["sign-in/app": "wrong_code"]
    await #expect(throws: WebSignIn.Failed.self) {
      try await signIn(endsOn: "smog://sign-in?code=abc")
    }
    #expect(!account.isSignedIn)
  }

  @Test func offlineAndTooManyKeepTheirOwnText() async {
    server.isDown = true
    await #expect(throws: URLError.self) { try await signIn(endsOn: "smog://sign-in?code=abc") }
    server.isDown = false
    server.broken = ["sign-in/app": "too_many"]
    await #expect(throws: APIError.self) { try await signIn(endsOn: "smog://sign-in?code=abc") }
    #expect(!account.isSignedIn)
  }

  @Test func closingTheSheetStopsIt() async {
    let work = Task {
      try await account.signIn(with: .google) { _ in
        withUnsafeCurrentTask { $0?.cancel() }
        return try #require(URL(string: "smog://sign-in?code=abc"))
      }
    }
    await #expect(throws: CancellationError.self) { try await work.value }
    #expect(server.calls.isEmpty)
  }

  @Test func aLinkNobodyAskedForDoesNothing() throws {
    let link = try #require(URL(string: "smog://sign-in?code=abc"))
    #expect(SharedLink(link) == nil)
    #expect(GestureLink(link) == nil)
  }
}
