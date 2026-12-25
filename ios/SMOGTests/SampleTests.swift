import Foundation
import Testing

@testable import SMOG

/// Real answers from the server. If one no longer fits our models, the API broke this app.
struct SampleTests {
  @Test func health() throws {
    #expect(try sample("health", as: Health.self).ok)
  }

  @Test func gesture() throws {
    let gesture = try sample("gesture", as: Gesture.self)
    #expect(gesture.slug == "aap")
    #expect(!gesture.keywords.isEmpty)
    #expect(!gesture.categories.isEmpty)
    #expect(gesture.videoUrl.host() != nil)
    #expect(gesture.videoUrl.pathExtension == "mp4")
    #expect(gesture.sponsor?.name == "Bakkerij Jan")
    #expect(gesture.sponsor?.logoUrl != nil)
  }

  @Test func gestures() throws {
    let list = try sample("gestures", as: GestureList.self)
    #expect(!list.gestures.isEmpty)
    #expect(!list.categories.isEmpty)
  }

  @Test func search() throws {
    #expect(try !sample("search", as: SearchResults.self).gestures.isEmpty)
  }

  @Test func notFound() throws {
    #expect(try sample("not-found", as: APIError.self).code == "not_found")
  }

  @Test func account() throws {
    #expect(try sample("me", as: User.self).name == "Alex")
    let answer = try sample("signed-in", as: SignedIn.self)
    #expect(!answer.token.isEmpty)
    #expect(answer.user.name == nil)
    #expect(try sample("signed-out", as: APIError.self).code == "signed_out")
    #expect(try sample("wrong-code", as: APIError.self).code == "wrong_code")
  }

  @Test func lists() throws {
    let mine = try sample("lists", as: MyLists.self)
    #expect(mine.favorites == ["eten", "aap"])
    #expect(mine.lists.map(\.gestures.count) == [2, 0])
    #expect(try sample("list", as: MyList.self).shareUrl != nil)
    #expect(try sample("shared-list", as: SharedList.self).gestures == ["eten", "drinken"])
  }

  @Test func oldGuest() throws {
    let answer = try sample("guest", as: OldGuestAnswer.self)
    #expect(!answer.favorites.isEmpty)
    #expect(!answer.lists.isEmpty)
  }

  @Test func lessons() throws {
    let lessons = try sample("lessons", as: Lessons.self).lessons
    #expect(lessons.map(\.gestures.count) == [2, 0])
    #expect(lessons.map(\.notes) == ["Eten en drinken", nil])
  }

  @Test func emptyFieldsAreLeftOutAndNewFieldsAreIgnored() throws {
    let json = """
      {"slug":"aap","name":"Aap","keywords":[],"categories":[],"videoUrl":"https://a.be/a.mp4","new":1}
      """
    let gesture = try JSONDecoder().decode(Gesture.self, from: Data(json.utf8))
    #expect(gesture.description == nil)
    #expect(gesture.sponsor == nil)
  }

  @Test(arguments: [#"{"name":"Jan"}"#, #"{"name":"Jan","logoUrl":""}"#])
  func aSponsorWithoutAGoodLogoKeepsItsName(sponsor: String) throws {
    let json = """
      {"slug":"aap","name":"Aap","keywords":[],"categories":[],"videoUrl":"https://a.be/a.mp4","sponsor":\(sponsor)}
      """
    let gesture = try JSONDecoder().decode(Gesture.self, from: Data(json.utf8))
    #expect(gesture.sponsor?.name == "Jan")
  }
}

func sample<T: Decodable>(_ name: String, as type: T.Type) throws -> T {
  try JSONDecoder().decode(type, from: sampleData(name))
}

func sampleData(_ name: String) throws -> Data {
  let repo = URL(filePath: #filePath).appending(path: "../../..").standardized
  return try Data(contentsOf: repo.appending(path: "api/samples/\(name).json"))
}
