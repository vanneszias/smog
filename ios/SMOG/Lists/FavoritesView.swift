import SwiftUI

struct FavoritesView: View {
  @Environment(Account.self) private var account
  @Environment(Catalogue.self) private var catalogue

  var body: some View {
    NavigationStack {
      WithCatalogue { _ in
        let gestures = catalogue.find(account.favorites)
        if !gestures.isEmpty {
          List {
            Section {
              ForEach(gestures) { NavigationLink($0.name, value: $0) }
            }
            if !account.isSignedIn {
              Section {
                Text(
                  "Je favorieten staan nu alleen op dit toestel. Log in om ze op al je toestellen te bewaren."
                )
                SignInButton()
              }
            }
          }
          .refreshable { await account.refresh() }
        } else {
          WithAccount {
            ContentUnavailableView(
              "Favorieten", systemImage: "heart",
              description: Text("Je hebt nog geen favorieten. Open een gebaar en bewaar het."))
          }
        }
      }
      .navigationTitle("Favorieten")
      .navigationDestination(for: Gesture.self) { GestureView(gesture: $0) }
    }
  }
}

/// Waits for the first answer after signing in, and says so when it does not come.
struct WithAccount<Content: View>: View {
  @ViewBuilder let content: () -> Content

  @Environment(Account.self) private var account

  var body: some View {
    if account.isLoaded {
      content()
    } else if account.failed {
      FailedView(title: "Je favorieten en lijsten laden niet") {
        Task { await account.refresh() }
      }
    } else {
      ProgressView("Laden")
    }
  }
}

struct FavoriteButton: View {
  let slug: String

  @Environment(Account.self) private var account

  var body: some View {
    let isFavorite = account.favorites.contains(slug)
    Button(
      isFavorite ? "Verwijder uit favorieten" : "Bewaar als favoriet",
      systemImage: isFavorite ? "heart.fill" : "heart"
    ) {
      account.setFavorite(slug, !isFavorite)
    }
  }
}
