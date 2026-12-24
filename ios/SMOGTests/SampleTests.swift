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
    #expect(gesture.slug == "hallo")
    #expect(!gesture.name.isEmpty)
    #expect(gesture.playbackId != nil)
  }

  @Test func notFound() throws {
    #expect(try sample("not-found", as: APIError.self).code == "not_found")
  }

  @Test func emptyFieldsAreLeftOutAndNewFieldsAreIgnored() throws {
    let json = Data(#"{"slug":"hallo","name":"Hallo","new":1}"#.utf8)
    let gesture = try JSONDecoder().decode(Gesture.self, from: json)
    #expect(gesture.description == nil)
    #expect(gesture.keywords == nil)
    #expect(gesture.playbackId == nil)
  }

  private func sample<T: Decodable>(_ name: String, as type: T.Type) throws -> T {
    let repo = URL(filePath: #filePath).appending(path: "../../..").standardized
    let data = try Data(contentsOf: repo.appending(path: "api/samples/\(name).json"))
    return try JSONDecoder().decode(type, from: data)
  }
}
