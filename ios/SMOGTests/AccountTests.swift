import Foundation
import Testing

@testable import SMOG

/// A server that answers what the test wants.
private final class FakeServer {
  var isDown = false
  var isSignedOut = false
  var calls: [String] = []

  func answer(_ call: Call, _ token: String?) throws -> Data {
    calls.append("\(call.method) \(call.path)")
    if isDown { throw URLError(.notConnectedToInternet) }
    if isSignedOut { throw APIError(code: "signed_out", message: "") }
    return switch call.path {
    case "sign-in": try sampleData("signed-in")
    case "me": try sampleData("me")
    case "lists": try sampleData("lists")
    case "lists/list-1": try sampleData("list")
    default: Data()
    }
  }
}

struct AccountTests {
  private let folder = URL.temporaryDirectory.appending(path: "\(UUID())")
  private let server = FakeServer()
  private let tokens: TokenStore

  init() {
    var token: String?
    tokens = TokenStore(read: { token }, write: { token = $0 })
  }

  /// Starts the app. A second time is a restart.
  private func open() -> Account {
    Account(folder: folder, tokens: tokens) { [server] in try server.answer($0, $1) }
  }

  private var copyExists: Bool {
    FileManager.default.fileExists(atPath: folder.appending(path: "account/copy.json").path)
  }

  @Test func guestFavoritesStayUntilTheServerHasThem() async throws {
    let account = open()
    account.setFavorite("mama", true)
    account.setFavorite("appel", true)
    #expect(open().favorites == ["appel", "mama"])

    try await account.signIn(email: "a@example.com", code: "123456")
    server.isDown = true
    await account.refresh()
    #expect(account.favorites == ["appel", "mama"])
    await account.signOut()
    #expect(open().favorites == ["appel", "mama"])

    server.isDown = false
    try await account.signIn(email: "a@example.com", code: "123456")
    await account.refresh()
    #expect(server.calls.contains("POST favorites"))
    // From now on the server knows best.
    #expect(account.favorites == ["eten", "aap"])
    await account.signOut()
    #expect(open().favorites.isEmpty)
  }

  @Test func showsTheCopyOffline() async throws {
    let account = open()
    try await account.signIn(email: "a@example.com", code: "123456")
    await account.refresh()

    let restarted = open()
    #expect(restarted.user?.name == "Alex")
    #expect(restarted.favorites == ["eten", "aap"])
    #expect(restarted.lists.count == 2)
  }

  @Test func aDeadTokenCleansUp() async throws {
    let account = open()
    try await account.signIn(email: "a@example.com", code: "123456")
    await account.refresh()
    #expect(copyExists)

    server.isSignedOut = true
    await account.refresh()
    #expect(!account.isSignedIn)
    #expect(account.user == nil)
    #expect(account.favorites.isEmpty)
    #expect(account.lists.isEmpty)
    #expect(tokens.read() == nil)
    #expect(!copyExists)
  }

  @Test func aNewInstallForgetsAnOldToken() {
    tokens.write("old")
    #expect(!open().isSignedIn)
    #expect(tokens.read() == nil)
  }

  @Test func undoesWhatTheServerDidNotGet() async throws {
    let account = open()
    try await account.signIn(email: "a@example.com", code: "123456")
    await account.refresh()

    server.isDown = true
    let favorite = account.setFavorite("aap", false)
    let order = account.reorder("list-1", ["drinken", "eten"])
    #expect(account.favorites == ["eten"])
    #expect(account.lists[0].gestures == ["drinken", "eten"])
    await favorite?.value
    await order.value
    #expect(account.favorites == ["eten", "aap"])
    #expect(account.lists[0].gestures == ["eten", "drinken"])
    #expect(account.message != nil)
  }

  @Test func anUnknownGestureKeepsItsPlace() {
    #expect(["a", "new", "b", "c"].reordered(["c", "a", "b"]) == ["c", "new", "a", "b"])
  }

  @Test func readsLinksToLists() {
    func token(_ text: String) -> String? { URL(string: text).flatMap(SharedLink.init)?.token }
    #expect(token("https://app.smog.vlaanderen/lists/abc") == "abc")
    #expect(token("smog://lists/abc") == "abc")
    #expect(token("smog:///lists/abc") == "abc")
    #expect(token("smog://lists") == nil)
    #expect(token("https://app.smog.vlaanderen/gestures/aap") == nil)
  }
}
