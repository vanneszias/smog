import Foundation
import Testing

@testable import SMOG

struct SponsorTests {
  @Test(
    arguments: [
      // The last 4 seconds.
      (0, 10, false), (5.9, 10, false), (6, 10, true), (10, 10, true),
      // Shorter than 8 seconds: the last half.
      (0, 3, false), (1.4, 3, false), (1.5, 3, true),
      // Exactly 8 seconds: both rules agree.
      (3.9, 8, false), (4, 8, true),
      // A length we do not know.
      (5, .nan, false),
    ] as [(Double, Double, Bool)])
  func showsAtTheEnd(time: Double, duration: Double, shows: Bool) {
    #expect(isAtEnd(time, of: duration) == shows)
  }

  @Test func linksToTheSite() throws {
    let gesture = try sample("gesture", as: Gesture.self)
    let link = API.sponsorPage(for: gesture).absoluteString
    #expect(link == API.site.absoluteString + "/sponsor?gesture=aap")
  }
}
