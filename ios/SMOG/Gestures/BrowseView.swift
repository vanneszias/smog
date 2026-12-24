import SwiftUI

struct BrowseView: View {
  @Environment(Catalogue.self) private var catalogue
  /// A category slug. Nil means all categories.
  @State private var category: String?

  var body: some View {
    NavigationStack {
      content
        .navigationTitle("SMOG-gebaren")
        .navigationDestination(for: Gesture.self) { GestureView(gesture: $0) }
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
