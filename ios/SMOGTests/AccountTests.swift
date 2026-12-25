import Foundation
import Testing

@testable import SMOG

/// A server that answers what the test wants.
final class FakeServer {
  var isDown = false
  var isSignedOut = false
  var role = "user"
  var lessonsError: (any Error)?
  /// What a guest of the old app had.
  var oldGuest = #"{"favorites":[],"lists":[]}"#
  /// Paths that fail, with the code of the error.
  var broken: [String: String] = [:]
  var calls: [String] = []
  /// The favorites the app sent last.
  var sentGestures: [String]?
  /// Of the last sign-in.
  var lastBody: Call.Body?

  func answer(_ call: Call, _ token: String?) throws -> Data {
    calls.append("\(call.method) \(call.path)")
    if isDown { throw URLError(.notConnectedToInternet) }
    if let code = broken[call.path] { throw APIError(code: code, message: "") }
    if call.path.hasPrefix("sign-in") { lastBody = call.body }
    if call.path == "favorites" { sentGestures = call.body?.gestures }
    if isSignedOut { throw APIError(code: "signed_out", message: "") }
    return switch call.path {
    case "sign-in", "sign-in/app": try sampleData("signed-in")
    case "guest": Data(oldGuest.utf8)
    case "me": try me()
    case "lessons": try lessons()
    case "lists": try sampleData("lists")
    case "lists/list-1": try sampleData("list")
    default: Data()
    }
  }

  private func me() throws -> Data {
    let user = try sample("me", as: User.self)
    return try JSONEncoder().encode(
      User(email: user.email, name: user.name, locale: user.locale, role: role))
  }

  private func lessons() throws -> Data {
    if let lessonsError { throw lessonsError }
    return try sampleData("lessons")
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
    Account(folder: folder, oldApp: OldApp(folder: folder), tokens: tokens) { [server] in
      try server.answer($0, $1)
    }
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

  /// Signs in and loads everything.
  private func openAsTeacher() async throws -> Account {
    server.role = "teacher"
    let account = open()
    try await account.signIn(email: "a@example.com", code: "123456")
    await account.refresh()
    #expect(account.lessons?.map(\.name) == ["Les 1", "Les 2"])
    return account
  }

  @Test func aTeacherReadsLessonsOffline() async throws {
    _ = try await openAsTeacher()
    #expect(open().lessons?.count == 2)
  }

  @Test(arguments: ["user", "new-role"])
  func othersNeverAskForLessons(role: String) async throws {
    server.role = role
    let account = open()
    try await account.signIn(email: "a@example.com", code: "123456")
    await account.refresh()
    #expect(account.user?.role == role)
    #expect(account.lists.count == 2)
    #expect(account.lessons == nil)
    #expect(!server.calls.contains("GET lessons"))
  }

  @Test func aNewRoleRemovesLessons() async throws {
    let account = try await openAsTeacher()
    server.role = "user"
    await account.refresh()
    #expect(account.lessons == nil)
    #expect(open().lessons == nil)
  }

  @Test func notAllowedRemovesLessons() async throws {
    let account = try await openAsTeacher()
    server.lessonsError = APIError(code: "not_allowed", message: "")
    await account.refresh()
    #expect(account.lessons == nil)
    #expect(open().lessons == nil)
    #expect(account.lists.count == 2)
  }

  @Test func failingLessonsKeepTheRest() async throws {
    let account = try await openAsTeacher()
    server.lessonsError = URLError(.badServerResponse)
    await account.refresh()
    #expect(!account.failed)
    #expect(account.favorites == ["eten", "aap"])
    #expect(account.lists.count == 2)
    #expect(account.lessons?.count == 2)
  }

  @Test func signingOutRemovesLessons() async throws {
    let account = try await openAsTeacher()
    await account.signOut()
    #expect(account.lessons == nil)
    #expect(!copyExists)
  }

  @Test func opensACopyFromBeforeLessons() throws {
    let json = """
      {"user":{"email":"a@example.com","name":"Alex","locale":"nl","role":"teacher"},
      "mine":{"favorites":["aap"],"lists":[]}}
      """
    let file = folder.appending(path: "account/copy.json")
    try FileManager.default.createDirectory(
      at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    try Data(json.utf8).write(to: file)
    tokens.write("token")

    let account = open()
    #expect(account.user?.name == "Alex")
    #expect(account.favorites == ["aap"])
    #expect(account.lessons == nil)
  }

  @Test func anUnknownGestureKeepsItsPlace() {
    #expect(["a", "new", "b", "c"].reordered(["c", "a", "b"]) == ["c", "new", "a", "b"])
  }

  @Test func readsLinksToGestures() {
    func slug(_ text: String) -> String? { URL(string: text).flatMap(GestureLink.init)?.slug }
    #expect(slug("https://app.smog.vlaanderen/gestures/aap") == "aap")
    #expect(slug("https://app.smog.vlaanderen/gestures/k57abc?from=qr") == "k57abc")
    #expect(slug("smog://gestures/aap") == "aap")
    #expect(slug("smog:///gestures/aap/") == "aap")
    #expect(slug("https://app.smog.vlaanderen/gestures") == nil)
    #expect(slug("https://app.smog.vlaanderen/gestures/aap/notes") == nil)
    #expect(slug("smog://lists/abc") == nil)
    #expect(Call.gesture("k57abc").path == "gestures/k57abc")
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
