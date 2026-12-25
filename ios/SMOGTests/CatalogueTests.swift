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

  @Test(arguments: ["", "{ broken", #"{"gestures":[{"slug":"aap"}]}"#])
  func ignoresABrokenOrOldFile(text: String) throws {
    try Disk.write(GestureList(gestures: [], categories: []), to: file)
    try Data(text.utf8).write(to: file)
    #expect(Catalogue(file: file).list == nil)
  }

  @Test func readsACopyFromBeforeSponsors() throws {
    let json = """
      {"gestures":[{"slug":"aap","name":"Aap","keywords":[],"categories":[],"playbackId":"a"}],
       "categories":[]}
      """
    try Disk.write(GestureList(gestures: [], categories: []), to: file)
    try Data(json.utf8).write(to: file)
    let gesture = try #require(Catalogue(file: file).list?.gestures.first)
    #expect(gesture.sponsor == nil)
  }

  @Test func worksWithoutAFile() {
    #expect(Catalogue(file: file).list == nil)
  }
}
