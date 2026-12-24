import SwiftUI

struct GestureView: View {
  let slug: String

  private enum Phase {
    case loading, notFound, failed
    case loaded(Gesture)
  }

  @State private var phase = Phase.loading
  @State private var attempt = 0

  var body: some View {
    content
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .task(id: attempt) { await load() }
  }

  @ViewBuilder private var content: some View {
    switch phase {
    case .loading:
      ProgressView("Laden")
    case .notFound:
      ContentUnavailableView("Dit gebaar bestaat niet", systemImage: "magnifyingglass")
    case .failed:
      ContentUnavailableView {
        Label("Het gebaar laadt niet", systemImage: "wifi.exclamationmark")
      } description: {
        Text("Kijk of je internet hebt en probeer opnieuw.")
      } actions: {
        Button("Probeer opnieuw") { attempt += 1 }
      }
    case .loaded(let gesture):
      detail(gesture)
    }
  }

  private func detail(_ gesture: Gesture) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        if let playbackId = gesture.playbackId {
          LoopingVideo(playbackId: playbackId)
            .aspectRatio(16 / 9, contentMode: .fit)
        }
        if let description = gesture.description {
          Text(description)
        }
        if let keywords = gesture.keywords, !keywords.isEmpty {
          VStack(alignment: .leading) {
            Text("Zoekwoorden").font(.headline)
            Text(keywords, format: .list(type: .and, width: .narrow))
          }
        }
      }
      .frame(maxWidth: 700, alignment: .leading)
      .padding()
      .frame(maxWidth: .infinity)
    }
    .navigationTitle(gesture.name)
  }

  private func load() async {
    phase = .loading
    do {
      phase = .loaded(try await API.gesture(slug))
    } catch let error as APIError where error.code == "not_found" {
      phase = .notFound
    } catch {
      phase = .failed
    }
  }
}
