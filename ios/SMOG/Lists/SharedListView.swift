import SwiftUI

/// Someone else's list. You can only look.
struct SharedListView: View {
  let link: SharedLink

  @State private var list: SharedList?
  @State private var failure: (any Error)?
  @State private var attempt = 0

  var body: some View {
    // The stack keeps the task alive when the content changes.
    ZStack { content }
      .navigationTitle(list?.name ?? "")
      .task(id: attempt) { await load() }
  }

  @ViewBuilder private var content: some View {
    if let list {
      ReadOnlyList(notes: list.notes, slugs: list.gestures)
    } else if (failure as? APIError)?.code == "not_found" {
      ContentUnavailableView("Dit bestaat niet meer.", systemImage: "list.bullet")
    } else if failure != nil {
      FailedView(title: "De lijst laadt niet") {
        failure = nil
        attempt += 1
      }
    } else {
      ProgressView("Laden")
    }
  }

  private func load() async {
    // Coming back from a gesture runs this again.
    if list != nil { return }
    do {
      list = try await API.get(.sharedList(link.token))
    } catch {
      if !Task.isCancelled { failure = error }
    }
  }
}

/// The notes and gestures of a shared list or a lesson.
struct ReadOnlyList: View {
  let notes: String?
  let slugs: [String]

  @Environment(Catalogue.self) private var catalogue

  var body: some View {
    WithCatalogue { _ in
      List {
        let gestures = catalogue.find(slugs)
        if let notes, !notes.isEmpty {
          Section("Notities") { Text(notes) }
        }
        Section("Gebaren") {
          if gestures.isEmpty { Text("Deze lijst is nog leeg.") }
          ForEach(gestures) { NavigationLink($0.name, value: $0) }
        }
      }
    }
  }
}
