import Foundation
import Testing

@testable import SMOG

/// The copy on disk, for reading offline.
struct CatalogueTests {
  private let file = URL.temporaryDirectory.appending(path: "\(UUID())/nl.json")

  @Test func showsTheCopyOnDisk() throws {
    let list = try sample("gestures", as: GestureList.self)
    try Disk.write(list, to: file)
    #expect(Catalogue(file: file).list == list)
  }

  @Test(
    arguments: [
      "", "{ broken", #"{"gestures":[{"slug":"aap"}]}"#,
      // From before `videoUrl`.
      #"{"gestures":[{"slug":"aap","name":"Aap","keywords":[],"categories":[],"playbackId":"a"}],"categories":[]}"#,
    ])
  func ignoresABrokenOrOldFile(text: String) throws {
    try Disk.write(GestureList(gestures: [], categories: []), to: file)
    try Data(text.utf8).write(to: file)
    #expect(Catalogue(file: file).list == nil)
  }

  @Test func readsACopyFromBeforeSponsors() throws {
    let json = """
      {"gestures":[{"slug":"aap","name":"Aap","keywords":[],"categories":[],"videoUrl":"https://a.be/a.mp4"}],
       "categories":[]}
      """
    try Disk.write(GestureList(gestures: [], categories: []), to: file)
    try Data(json.utf8).write(to: file)
    let gesture = try #require(Catalogue(file: file).list?.gestures.first)
    #expect(gesture.sponsor == nil)
  }

  @Test func knowsWhenAVideoHasANewAddress() throws {
    let list = try sample("gestures", as: GestureList.self)
    try Disk.write(list, to: file)
    let catalogue = Catalogue(file: file)
    let now = try #require(list.gestures.first)
    #expect(catalogue.newVideo(for: now) == nil)
    let old = try gesture(now.slug, video: "https://a.be/old.mp4")
    #expect(catalogue.newVideo(for: old) == now.videoUrl)
    let deleted = try gesture("deleted", video: "https://a.be/old.mp4")
    #expect(catalogue.newVideo(for: deleted) == nil)
  }

  private func gesture(_ slug: String, video: String) throws -> Gesture {
    let json = """
      {"slug":"\(slug)","name":"","keywords":[],"categories":[],"videoUrl":"\(video)"}
      """
    return try JSONDecoder().decode(Gesture.self, from: Data(json.utf8))
  }

  @Test func worksWithoutAFile() {
    #expect(Catalogue(file: file).list == nil)
  }
}
