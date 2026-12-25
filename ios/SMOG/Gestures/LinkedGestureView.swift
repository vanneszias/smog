import SwiftUI

/// The gesture of a link. One we have opens at once, also offline.
struct LinkedGestureView: View {
  let link: GestureLink

  @Environment(Catalogue.self) private var catalogue
  @State private var loaded: Gesture?
  @State private var failure: (any Error)?
  @State private var attempt = 0

  var body: some View {
    // The stack keeps the task alive when the content changes.
    ZStack { content }
      .task(id: attempt) { await load() }
  }

  @ViewBuilder private var content: some View {
    if let gesture = loaded ?? catalogue.find([link.slug]).first {
      GestureView(gesture: gesture)
    } else if (failure as? APIError)?.code == "not_found" {
      ContentUnavailableView("Dit bestaat niet meer.", systemImage: "hand.raised")
    } else if failure != nil {
      FailedView(title: "Het gebaar laadt niet") {
        failure = nil
        attempt += 1
      }
    } else {
      ProgressView("Laden")
    }
  }

  private func load() async {
    if loaded != nil || !catalogue.find([link.slug]).isEmpty { return }
    do {
      loaded = try await API.get(.gesture(link.slug))
    } catch {
      if !Task.isCancelled { failure = error }
    }
  }
}
