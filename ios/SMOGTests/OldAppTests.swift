import Foundation
import Testing

@testable import SMOG

/// What someone without an account had in the old app.
struct OldAppTests {
  private let folder = URL.temporaryDirectory.appending(path: "\(UUID())")
  private let server = FakeServer()
  private let tokens: TokenStore
  private let oldApp: OldApp

  init() throws {
    var token: String?
    tokens = TokenStore(read: { token }, write: { token = $0 })
    oldApp = OldApp(folder: folder.appending(path: "old"))
    try FileManager.default.createDirectory(at: oldApp.folder, withIntermediateDirectories: true)
    server.oldGuest = """
      {"favorites":["aap","mama"],
      "lists":[{"name":"Thuis","notes":"Eten","gestures":["eten","drinken"]},{"name":"Leeg","gestures":[]}]}
      """
  }

  /// Starts the app. A second time is a restart.
  private func open() -> Account {
    Account(folder: folder.appending(path: "new"), oldApp: oldApp, tokens: tokens) { [server] in
      try server.answer($0, $1)
    }
  }

  private func write(_ text: String, to name: String = "manifest.json") throws {
    try Data(text.utf8).write(to: oldApp.folder.appending(path: name))
  }

  private func writeGuest() throws {
    try write(#"{"@smog_guest_mode":"true","@smog_guest_id":"guest_1","big":null}"#)
  }

  private func manifest() throws -> NSDictionary? {
    let data = try Data(contentsOf: oldApp.folder.appending(path: "manifest.json"))
    return try JSONSerialization.jsonObject(with: data) as? NSDictionary
  }

  private var guestCalls: Int { server.calls.count { $0 == "POST guest" } }

  // MARK: The manifest

  @Test func readsAPlainValue() throws {
    try writeGuest()
    #expect(oldApp.guestId == "guest_1")
  }

  @Test(arguments: [
    "", "{", "[]", "{}", #"{"@smog_guest_id":""}"#, #"{"@smog_guest_id":1}"#,
    // The value has its own file, but that is gone.
    #"{"@smog_guest_id":null}"#,
  ])
  func aBrokenOrEmptyManifestHasNoGuest(text: String) async throws {
    try write(text)
    await open().bringOver()
    #expect(server.calls.isEmpty)
    #expect(try Data(contentsOf: oldApp.folder.appending(path: "manifest.json")) == Data(text.utf8))
  }

  @Test func aNewInstallAsksNothing() async {
    let account = open()
    await account.bringOver()
    #expect(server.calls.isEmpty)
    #expect(account.oldLists.isEmpty)
  }

  @Test func readsAndRemovesABigValue() throws {
    // md5 -s @smog_guest_id
    let file = "14e36fa78339aaaa815886979b23de27"
    let big = String(repeating: "a", count: 1025)
    try write(#"{"@smog_guest_id":null,"other":null}"#)
    try write(big, to: file)
    try write("stays", to: "other-file")
    #expect(oldApp.guestId == big)

    try oldApp.removeGuestId()
    #expect(oldApp.guestId == nil)
    #expect(try manifest() == ["other": NSNull()])
    #expect(
      try FileManager.default.contentsOfDirectory(atPath: oldApp.folder.path).sorted()
        == ["manifest.json", "other-file"])
  }

  // MARK: Bringing it over

  @Test func bringsEverythingOverOnce() async throws {
    try writeGuest()
    let account = open()
    account.setFavorite("mama", true)
    account.setFavorite("appel", true)
    await account.bringOver()
    #expect(account.favorites == ["appel", "mama", "aap"])
    #expect(account.oldLists.map(\.name) == ["Thuis", "Leeg"])
    #expect(try manifest() == ["@smog_guest_mode": "true", "big": NSNull()])

    // Also when the old id could not be removed.
    try writeGuest()
    account.setFavorite("aap", false)
    let restarted = open()
    await restarted.bringOver()
    #expect(guestCalls == 1)
    #expect(restarted.favorites == ["appel", "mama"])
    #expect(restarted.oldLists.map(\.gestures) == [["eten", "drinken"], []])
  }

  @Test func triesAgainAfterAFailure() async throws {
    try writeGuest()
    let before = try manifest()
    let account = open()
    account.setFavorite("appel", true)
    server.isDown = true
    await account.bringOver()
    server.isDown = false
    server.broken = ["guest": "too_many"]
    await account.bringOver()
    // A 503: the guests are not on the server yet.
    server.broken = ["guest": "not_ready"]
    await account.bringOver()
    server.broken = [:]
    let answer = server.oldGuest
    server.oldGuest = "<html>"
    await account.bringOver()
    #expect(guestCalls == 4)
    #expect(account.favorites == ["appel"])
    #expect(account.message == nil)
    #expect(try manifest() == before)

    server.oldGuest = answer
    let restarted = open()
    await restarted.bringOver()
    #expect(restarted.favorites == ["appel", "aap", "mama"])
    #expect(restarted.oldLists.count == 2)
  }

  @Test func anUnknownGuestKeepsTheOldId() async throws {
    try writeGuest()
    server.oldGuest = #"{"favorites":[],"lists":[]}"#
    await open().bringOver()
    await open().bringOver()
    #expect(guestCalls == 1)
    #expect(oldApp.guestId == "guest_1")
  }

  @Test func aHiddenGestureIsKeptAndShowsLater() async throws {
    try writeGuest()
    server.oldGuest = """
      {"favorites":["aap","hidden","mama"],
      "lists":[{"name":"Thuis","notes":"","gestures":["hidden","aap"]}]}
      """
    let account = open()
    await account.bringOver()
    #expect(open().favorites == ["aap", "hidden", "mama"])
    #expect(open().oldLists.map(\.gestures) == [["hidden", "aap"]])

    let before = try catalogue(["aap", "mama"])
    #expect(before.find(account.favorites).map(\.slug) == ["aap", "mama"])
    #expect(before.count(account.oldLists[0].gestures) == 1)
    let after = try catalogue(["aap", "hidden", "mama"])
    #expect(after.find(account.favorites).map(\.slug) == ["aap", "hidden", "mama"])
    #expect(after.count(account.oldLists[0].gestures) == 2)

    try await account.signIn(email: "a@example.com", code: "123456")
    await account.refresh()
    #expect(server.sentGestures == ["aap", "hidden", "mama"])
  }

  private func catalogue(_ slugs: [String]) throws -> Catalogue {
    let file = folder.appending(path: "\(slugs.count).json")
    let gestures = try slugs.map {
      Gesture(
        slug: $0, name: $0, description: nil, keywords: [], categories: [],
        videoUrl: try #require(URL(string: "https://a.be/a.mp4")), sponsor: nil)
    }
    try Disk.write(GestureList(gestures: gestures, categories: []), to: file)
    return Catalogue(file: file)
  }

  // MARK: Signing in

  @Test func signingInMovesTheLists() async throws {
    try writeGuest()
    let account = open()
    await account.bringOver()
    try await account.signIn(email: "a@example.com", code: "123456")
    server.broken = ["guest/lists": "too_many"]
    await account.refresh()
    #expect(account.oldLists.count == 2)
    #expect(open().oldLists.count == 2)
    #expect(account.lists.count == 2)
    #expect(account.message == nil)

    server.broken = [:]
    await account.refresh()
    #expect(account.oldLists.isEmpty)
    #expect(account.lists.count == 2)

    await account.signOut()
    await account.bringOver()
    #expect(account.oldLists.isEmpty)
    let restarted = open()
    await restarted.bringOver()
    #expect(restarted.oldLists.isEmpty)
    #expect(restarted.favorites.isEmpty)
    #expect(guestCalls == 1)
    #expect(server.calls.count { $0 == "POST guest/lists" } == 2)
  }

  @Test func anUnknownGuestKeepsTheListsAndAsksOncePerStart() async throws {
    try writeGuest()
    let account = open()
    await account.bringOver()
    try await account.signIn(email: "a@example.com", code: "123456")
    server.broken = ["guest/lists": "not_found"]
    await account.refresh()
    await account.refresh()
    #expect(server.calls.count { $0 == "POST guest/lists" } == 1)
    #expect(account.oldLists.count == 2)
    #expect(account.message == nil)
    #expect(!account.failed)

    let restarted = open()
    #expect(restarted.oldLists.count == 2)
    server.broken = [:]
    await restarted.refresh()
    #expect(restarted.oldLists.isEmpty)
  }

  @Test func someoneSignedInGetsEverythingInTheAccount() async throws {
    try writeGuest()
    let account = open()
    try await account.signIn(email: "a@example.com", code: "123456")
    await account.bringOver()
    #expect(server.calls.contains("POST favorites"))
    #expect(server.calls.contains("POST guest/lists"))
    #expect(account.oldLists.isEmpty)
    await account.signOut()
    #expect(open().favorites.isEmpty)
  }
}
