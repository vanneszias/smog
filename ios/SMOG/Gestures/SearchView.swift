import SwiftUI

/// The server searches and ranks. This screen only shows the answer.
struct SearchView: View {
  @State private var query = ""
  @State private var answer: (text: String, gestures: [Gesture])?
  @State private var failed = false
  @State private var attempt = 0

  private var text: String { query.trimmingCharacters(in: .whitespaces) }

  var body: some View {
    NavigationStack {
      content
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .navigationTitle("Zoeken")
        .navigationDestination(for: Gesture.self) { GestureView(gesture: $0) }
        .searchable(text: $query, prompt: "Zoek een gebaar")
    }
    // A new text cancels the old search.
    .task(id: [text, "\(attempt)"]) { await search() }
  }

  /// The last answer stays on screen while the next one loads, so nothing flickers.
  @ViewBuilder private var content: some View {
    if text.isEmpty {
      ContentUnavailableView("Zoek een gebaar", systemImage: "magnifyingglass")
    } else if failed {
      FailedView(title: "Zoeken lukt niet") {
        failed = false
        attempt += 1
      }
    } else if let answer {
      if answer.gestures.isEmpty {
        ContentUnavailableView(
          "Geen gebaren gevonden", systemImage: "magnifyingglass",
          description: Text("Probeer een ander woord."))
      } else {
        List(answer.gestures) { gesture in
          NavigationLink(gesture.name, value: gesture)
        }
      }
    } else {
      ProgressView("Laden")
    }
  }

  private func search() async {
    let text = text
    if text.isEmpty { answer = nil }
    if text.isEmpty || text == answer?.text {
      failed = false
      return
    }
    do {
      try await Task.sleep(for: .milliseconds(300))
      let gestures = try await (API.get(.search(text)) as SearchResults).gestures
      try Task.checkCancellation()
      answer = (text, gestures)
      failed = false
    } catch {
      if !Task.isCancelled { failed = true }
    }
  }
}
