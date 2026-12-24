import SwiftUI

struct RootView: View {
  @Environment(Catalogue.self) private var catalogue
  @Environment(\.scenePhase) private var scenePhase

  var body: some View {
    TabView {
      Tab("Gebaren", systemImage: "hand.raised") { BrowseView() }
      Tab("Zoeken", systemImage: "magnifyingglass", role: .search) { SearchView() }
    }
    .tabViewStyle(.sidebarAdaptable)
    // Runs at launch and each time the app comes back.
    .task(id: scenePhase) {
      if scenePhase != .background { await catalogue.refreshIfOld() }
    }
  }
}

/// Something did not load. The person can try again.
struct FailedView: View {
  let title: LocalizedStringKey
  let retry: () -> Void

  var body: some View {
    ContentUnavailableView {
      Label(title, systemImage: "wifi.exclamationmark")
    } description: {
      Text("Kijk of je internet hebt en probeer opnieuw.")
    } actions: {
      Button("Probeer opnieuw", action: retry)
    }
  }
}
