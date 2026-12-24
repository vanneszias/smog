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

  @ViewBuilder private var content: some View {
    if let list = catalogue.list {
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
    } else if catalogue.failed {
      FailedView(title: "De gebaren laden niet") {
        Task { await catalogue.refresh() }
      }
    } else {
      ProgressView("Laden")
    }
  }
}
