import Foundation
import Observation

/// The person, their favorites and their lists. Works without an account too: then it only
/// holds favorites. Shows the copy on disk at once, then asks the server for a new one.
@Observable
final class Account {
  /// The last answers of the server. Lists and lessons are nil until they loaded once.
  private struct Copy: Codable {
    var user: User? {
      didSet { if user?.isTeacher != true { lessons = nil } }
    }
    var mine: MyLists?
    /// Only for teachers.
    var lessons: [Lesson]?
  }

  /// What a guest of the old app had. Is there a file? Then it is here, and we never ask again.
  private struct OldGuest: Codable {
    /// Nil when the lists are in an account.
    var id: String?
    var lists: [OldList] = []
  }

  /// A change the server did not answer yet.
  private struct Change {
    let id = UUID()
    let show: (inout MyLists) -> Void
  }

  /// Something to tell the person. `RootView` shows it.
  var message: LocalizedStringResource?
  /// `RootView` shows the sign-in sheet.
  var showsSignIn = false
  private(set) var failed = false

  private var token: String?
  private var copy = Copy() {
    didSet { if token != nil { try? Disk.write(copy, to: copyFile) } }
  }
  /// Favorites the server does not have yet, the newest first.
  private var guestFavorites: [String] {
    didSet { try? Disk.write(guestFavorites, to: guestFile, backup: true) }
  }
  private var oldGuest: OldGuest?
  private var changes: [Change] = []

  /// The server does not know the old guest. Then we ask again at the next start.
  @ObservationIgnored private var oldGuestIsUnknown = false
  @ObservationIgnored private var lastCall: Task<Data, any Error>?
  private let copyFile: URL
  private let guestFile: URL
  private let oldGuestFile: URL
  private let oldApp: OldApp
  private let tokens: TokenStore
  private let send: (Call, String?) async throws -> Data

  init(
    folder: URL = .applicationSupportDirectory.appending(path: "SMOG"),
    oldApp: OldApp = OldApp(),
    tokens: TokenStore = .keychain,
    send: @escaping (Call, String?) async throws -> Data = { try await API.send($0, token: $1) }
  ) {
    copyFile = folder.appending(path: "account/copy.json")
    guestFile = folder.appending(path: "favorites.json")
    oldGuestFile = folder.appending(path: "old-guest.json")
    self.oldApp = oldApp
    self.tokens = tokens
    self.send = send
    guestFavorites = Disk.read(guestFile) ?? []
    oldGuest = Disk.read(oldGuestFile)
    // The Keychain outlives the app. No file means a new install, so the token is an old one.
    if FileManager.default.fileExists(atPath: copyFile.path) {
      token = tokens.read()
    } else {
      tokens.write(nil)
    }
    if token != nil { copy = Disk.read(copyFile) ?? Copy() }
  }

  var isSignedIn: Bool { token != nil }
  var isLoaded: Bool { !isSignedIn || copy.mine != nil }
  var user: User? { copy.user }
  var lists: [MyList] { shown.lists }
  /// Lists from the old app that are not in an account yet. You can only look.
  var oldLists: [OldList] { oldGuest?.lists ?? [] }
  /// Nil for who is not a teacher.
  var lessons: [Lesson]? { copy.lessons }
  /// Slugs, the newest first.
  var favorites: [String] { shown.favorites }

  private var shown: MyLists {
    var mine = copy.mine ?? MyLists()
    mine.favorites = guestFavorites + mine.favorites.filter { !guestFavorites.contains($0) }
    for change in changes { change.show(&mine) }
    return mine
  }

  // MARK: Signing in and out

  func sendCode(email: String) async throws {
    _ = try await send(.sendCode(email: email), nil)
  }

  func signIn(email: String, code: String) async throws {
    try await signIn(.signIn(email: email, code: code))
  }

  /// With Apple or Google. `open` shows our page, and gives the link where it ends.
  func signIn(with provider: WebSignIn.Provider, open: (URL) async throws -> URL) async throws {
    let attempt = WebSignIn()
    let code = try WebSignIn.code(in: await open(attempt.page(provider)))
    // Closed the sheet in the meantime? Then the person no longer wants this.
    try Task.checkCancellation()
    do {
      try await signIn(.webSignIn(code: code, verifier: attempt.verifier))
    } catch let error as APIError where error.code == "wrong_code" {
      // The person never saw this code.
      throw WebSignIn.Failed()
    }
  }

  private func signIn(_ call: Call) async throws {
    let answer: SignedIn = try decode(await send(call, nil))
    try Task.checkCancellation()
    token = answer.token
    copy = Copy(user: answer.user)
    tokens.write(answer.token)
    showsSignIn = false
  }

  /// Also works offline.
  func signOut() async {
    let old = token
    forget()
    _ = try? await send(.signOut, old)
  }

  func deleteAccount() async {
    do {
      _ = try await ask(.deleteMe).value
      forget()
    } catch {
      await report(error)
    }
  }

  func updateUser(name: String, locale: String) async {
    do {
      copy.user = try decode(await ask(.updateMe(name: name, locale: locale)).value)
    } catch {
      await report(error)
    }
  }

  private func forget() {
    token = nil
    tokens.write(nil)
    copy = Copy()
    changes = []
    failed = false
    try? FileManager.default.removeItem(at: copyFile)
  }

  // MARK: Loading

  func refresh() async {
    guard isSignedIn else { return }
    failed = false
    try? await joinGuestFavorites()
    try? await joinOldLists()
    do {
      copy.user = try decode(await ask(.me).value)
      copy.mine = try decode(await ask(.lists).value)
    } catch {
      failed = isSignedIn
      return
    }
    await refreshLessons()
  }

  /// Did it fail? Then the saved lessons stay, unless the person is no longer a teacher.
  private func refreshLessons() async {
    guard user?.isTeacher == true else { return }
    do {
      let answer: Lessons = try decode(await ask(.lessons).value)
      copy.lessons = answer.lessons
    } catch let error as APIError where error.code == "not_allowed" {
      copy.lessons = nil
    } catch {}
  }

  /// Only forgets them here when the server said yes. The next refresh tries again.
  private func joinGuestFavorites() async throws {
    let slugs = guestFavorites
    if slugs.isEmpty { return }
    _ = try await ask(.addFavorites(slugs)).value
    if var mine = copy.mine {
      mine.favorites = slugs + mine.favorites.filter { !slugs.contains($0) }
      copy.mine = mine
    }
    guestFavorites.removeAll { slugs.contains($0) }
  }

  // MARK: From the old app

  /// Gets what a guest of the old app had, once. Did it fail? Then the next call tries again.
  func bringOver() async {
    guard oldGuest == nil, let id = oldApp.guestId,
      let answer = try? await send(.oldGuest(id), nil),
      let found: OldGuestAnswer = try? decode(answer),
      // Another window can be first.
      oldGuest == nil
    else { return }
    let favorites = guestFavorites + found.favorites.filter { !guestFavorites.contains($0) }
    let guest = OldGuest(id: id, lists: found.lists)
    do {
      try Disk.write(favorites, to: guestFile, backup: true)
      try Disk.write(guest, to: oldGuestFile, backup: true)
    } catch { return }
    guestFavorites = favorites
    oldGuest = guest
    // Did the server know nothing? Then the id stays, so nobody can lose anything.
    if found.favorites.isEmpty && found.lists.isEmpty { return }
    try? oldApp.removeGuestId()
    await refresh()
  }

  /// Only forgets them here when the server said yes. The next refresh tries again.
  private func joinOldLists() async throws {
    guard let id = oldGuest?.id, !oldLists.isEmpty, !oldGuestIsUnknown else { return }
    do {
      _ = try await ask(.joinOldLists(id)).value
    } catch let error as APIError where error.code == "not_found" {
      oldGuestIsUnknown = true
      throw error
    }
    let done = OldGuest()
    oldGuest = done
    try Disk.write(done, to: oldGuestFile, backup: true)
  }

  // MARK: Favorites and lists

  @discardableResult
  func setFavorite(_ slug: String, _ isFavorite: Bool) -> Task<Void, Never>? {
    guard isSignedIn else {
      guestFavorites.removeAll { $0 == slug }
      if isFavorite { guestFavorites.insert(slug, at: 0) }
      return nil
    }
    return change(isFavorite ? .addFavorites([slug]) : .removeFavorite(slug)) {
      $0.favorites.removeAll { $0 == slug }
      if isFavorite { $0.favorites.insert(slug, at: 0) }
    } saved: {
      self.guestFavorites.removeAll { $0 == slug }
    }
  }

  @discardableResult
  func createList(name: String, notes: String) async throws -> MyList {
    let list: MyList = try decode(await ask(.createList(name: name, notes: notes)).value)
    copy.mine?.put(list)
    return list
  }

  func updateList(_ id: String, name: String, notes: String) async throws {
    copy.mine?.put(try decode(await ask(.updateList(id, name: name, notes: notes)).value))
  }

  func deleteList(_ id: String) {
    change(.deleteList(id)) { $0.lists.removeAll { $0.id == id } }
  }

  func add(_ slug: String, to id: String) {
    change(.addToList(id, slug)) {
      $0.edit(id) { if !$0.contains(slug) { $0.append(slug) } }
    }
  }

  func remove(_ slug: String, from id: String) {
    change(.removeFromList(id, slug)) {
      $0.edit(id) { $0.removeAll { $0 == slug } }
    }
  }

  @discardableResult
  func reorder(_ id: String, _ slugs: [String]) -> Task<Void, Never> {
    change(.reorderList(id, slugs)) { $0.edit(id) { $0 = slugs } }
  }

  func share(_ id: String) { change(.shareList(id)) { _ in } }
  func stopSharing(_ id: String) { change(.stopSharing(id)) { _ in } }

  /// Shows a change at once. The server says no, or nothing? Then it goes back, with a message.
  @discardableResult
  private func change(
    _ call: Call, show: @escaping (inout MyLists) -> Void, saved: @escaping () -> Void = {}
  ) -> Task<Void, Never> {
    let change = Change(show: show)
    changes.append(change)
    let task = ask(call)
    return Task {
      var failure: (any Error)?
      do {
        let answer = try await task.value
        if var mine = copy.mine {
          show(&mine)
          if !answer.isEmpty { mine.put(try decode(answer)) }
          copy.mine = mine
        }
        saved()
      } catch {
        failure = error
      }
      changes.removeAll { $0.id == change.id }
      if let failure { await report(failure) }
    }
  }

  // MARK: Asking the server

  /// One call at a time, so an old answer never hides a newer change.
  private func ask(_ call: Call) -> Task<Data, any Error> {
    let token = token
    let before = lastCall
    let task = Task {
      _ = await before?.result
      // Signed out while waiting? Then this call is not for the next person.
      guard let token, token == self.token else { throw CancellationError() }
      do {
        let answer = try await send(call, token)
        guard token == self.token else { throw CancellationError() }
        return answer
      } catch let error as APIError where error.code == "signed_out" {
        if token == self.token { forget() }
        throw error
      }
    }
    lastCall = task
    return task
  }

  private func report(_ error: any Error) async {
    if error is CancellationError { return }
    message = error.text
    if ["list_changed", "not_found"].contains((error as? APIError)?.code) { await refresh() }
  }

  private func decode<T: Decodable>(_ data: Data) throws -> T {
    try JSONDecoder().decode(T.self, from: data)
  }
}

extension MyLists {
  fileprivate mutating func edit(_ id: String, _ change: (inout [String]) -> Void) {
    guard let index = lists.firstIndex(where: { $0.id == id }) else { return }
    change(&lists[index].gestures)
  }

  /// Adds or replaces a list, with the newest change first.
  fileprivate mutating func put(_ list: MyList) {
    lists.removeAll { $0.id == list.id }
    lists.append(list)
    lists.sort { $0.updatedAt > $1.updatedAt }
  }
}
