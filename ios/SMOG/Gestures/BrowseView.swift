import SwiftUI

struct BrowseView: View {
  @Binding var link: GestureLink?

  @Environment(Catalogue.self) private var catalogue
  /// A category slug. Nil means all categories.
  @State private var category: String?
  @State private var path = NavigationPath()

  var body: some View {
    NavigationStack(path: $path) {
      content
        .navigationTitle("SMOG-gebaren")
        .navigationDestination(for: Gesture.self) { GestureView(gesture: $0) }
        .navigationDestination(for: GestureLink.self) { LinkedGestureView(link: $0).id($0) }
    }
    // A stack that is not on screen yet ignores its path. So we wait for it.
    .onChange(of: link, initial: true) {
      guard let link else { return }
      path = NavigationPath([link])
      self.link = nil
    }
  }

  private var content: some View {
    WithCatalogue { list in
      let gestures = list.gestures.filter { category == nil || $0.categories.contains(category!) }
      List(gestures) { gesture in
        NavigationLink(gesture.name, value: gesture)
      }
      .refreshable { await catalogue.refresh() }
      .overlay {
        if gestures.isEmpty {
          ContentUnavailableView("Geen gebaren gevonden", systemImage: "magnifyingglass")
        }
      }
      .toolbar {
        Picker("Categorie", selection: $category) {
          Text("Alle categorieën").tag(String?.none)
          ForEach(list.categories) { Text($0.name).tag(Optional($0.slug)) }
        }
      }
    }
  }
}

/// Waits for the gestures, and says so when they do not load.
struct WithCatalogue<Content: View>: View {
  @ViewBuilder let content: (GestureList) -> Content

  @Environment(Catalogue.self) private var catalogue

  var body: some View {
    if let list = catalogue.list {
      content(list)
    } else if catalogue.failed {
      FailedView(title: "De gebaren laden niet") {
        Task { await catalogue.refresh() }
      }
    } else {
      ProgressView("Laden")
    }
  }
}
