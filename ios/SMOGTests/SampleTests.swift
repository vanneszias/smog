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

  @Test func emptyFieldsAreLeftOutAndNewFieldsAreIgnored() throws {
    let json = """
      {"slug":"aap","name":"Aap","keywords":[],"categories":[],"playbackId":"a","new":1}
      """
    let gesture = try JSONDecoder().decode(Gesture.self, from: Data(json.utf8))
    #expect(gesture.description == nil)
  }
}

func sample<T: Decodable>(_ name: String, as type: T.Type) throws -> T {
  let repo = URL(filePath: #filePath).appending(path: "../../..").standardized
  let data = try Data(contentsOf: repo.appending(path: "api/samples/\(name).json"))
  return try JSONDecoder().decode(type, from: data)
}
