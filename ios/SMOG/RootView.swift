import SwiftUI

struct RootView: View {
  private enum Screen {
    case gestures, favorites, lists, account, search
  }

  @Environment(Catalogue.self) private var catalogue
  @Environment(Account.self) private var account
  @Environment(\.scenePhase) private var scenePhase
  @State private var screen = Screen.gestures
  /// A shared list to open.
  @State private var link: SharedLink?
  /// A gesture to open.
  @State private var gestureLink: GestureLink?

  var body: some View {
    @Bindable var account = account
    TabView(selection: $screen) {
      Tab("Gebaren", systemImage: "hand.raised", value: .gestures) {
        BrowseView(link: $gestureLink)
      }
      Tab("Favorieten", systemImage: "heart", value: .favorites) { FavoritesView() }
      Tab("Mijn lijsten", systemImage: "list.bullet", value: .lists) { ListsView(link: $link) }
      Tab("Account", systemImage: "person.crop.circle", value: .account) { AccountView() }
      Tab("Zoeken", systemImage: "magnifyingglass", value: .search, role: .search) { SearchView() }
    }
    .tabViewStyle(.sidebarAdaptable)
    .sheet(isPresented: $account.showsSignIn) { SignInView() }
    .alert(
      Text(account.message ?? ""),
      isPresented: Binding {
        account.message != nil
      } set: {
        if !$0 { account.message = nil }
      }
    ) {}
    // On a Mac a link opens in the window there is, not in a new one.
    .handlesExternalEvents(preferring: ["*"], allowing: ["*"])
    .onOpenURL { url in
      if let link = SharedLink(url) {
        self.link = link
        screen = .lists
      } else if let link = GestureLink(url) {
        gestureLink = link
        screen = .gestures
      }
    }
    // Runs at launch and each time the app comes back.
    .task(id: scenePhase) {
      if scenePhase != .background { await catalogue.refreshIfOld() }
    }
    .task(id: scenePhase) {
      if scenePhase == .active { await account.bringOver() }
    }
    .task(id: [scenePhase == .active, account.isSignedIn]) {
      if scenePhase == .active { await account.refresh() }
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
