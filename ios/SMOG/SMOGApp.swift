import SwiftUI

@main
struct SMOGApp: App {
  var body: some Scene {
    WindowGroup {
      NavigationStack {
        GestureView(slug: "hallo")
      }
    }
  }
}
