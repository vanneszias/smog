import SwiftUI

@main
struct SMOGApp: App {
  @State private var catalogue = Catalogue()
  @State private var account = Account()

  var body: some Scene {
    WindowGroup {
      RootView()
        .environment(catalogue)
        .environment(account)
        #if os(macOS)
          .frame(minWidth: 600, minHeight: 400)
        #endif
    }
  }
}
