import SwiftUI

struct ListsView: View {
  @Binding var link: SharedLink?

  @Environment(Account.self) private var account
  @State private var path = NavigationPath()
  @State private var makesList = false

  var body: some View {
    NavigationStack(path: $path) {
      Group {
        if account.isSignedIn { WithAccount { lists } } else { signedOut }
      }
      .navigationTitle("Mijn lijsten")
      .navigationDestination(for: MyList.ID.self) { ListView(id: $0) }
      .navigationDestination(for: SharedLink.self) { SharedListView(link: $0).id($0) }
      .navigationDestination(for: Gesture.self) { GestureView(gesture: $0) }
    }
    // A stack that is not on screen yet ignores its path. So we wait for it.
    .onChange(of: link, initial: true) {
      guard let link else { return }
      path = NavigationPath([link])
      self.link = nil
    }
  }

  private var signedOut: some View {
    ContentUnavailableView {
      Label("Mijn lijsten", systemImage: "list.bullet")
    } description: {
      Text("Log in om lijsten met gebaren te maken en te delen.")
    } actions: {
      SignInButton()
    }
  }

  private var lists: some View {
    List(account.lists) { list in
      NavigationLink(value: list.id) {
        VStack(alignment: .leading) {
          Text(list.name)
          Text("\(list.gestures.count) gebaren").foregroundStyle(.secondary)
        }
      }
    }
    .refreshable { await account.refresh() }
    .overlay {
      if account.lists.isEmpty {
        ContentUnavailableView("Je hebt nog geen lijsten.", systemImage: "list.bullet")
      }
    }
    .toolbar {
      Button("Nieuwe lijst", systemImage: "plus") { makesList = true }
    }
    .sheet(isPresented: $makesList) { ListForm() }
  }
}

/// On the gesture page. A check mark shows which lists hold the gesture.
struct AddToListMenu: View {
  let slug: String

  @Environment(Account.self) private var account
  @State private var makesList = false

  var body: some View {
    Group {
      if account.isSignedIn {
        Menu("Zet in een lijst", systemImage: "text.badge.plus") {
          Button("Nieuwe lijst", systemImage: "plus") { makesList = true }
          ForEach(account.lists) { list in
            Toggle(
              list.name,
              isOn: Binding {
                list.gestures.contains(slug)
              } set: { isOn in
                if isOn {
                  account.add(slug, to: list.id)
                } else {
                  account.remove(slug, from: list.id)
                }
              })
          }
        }
      } else {
        Button("Zet in een lijst", systemImage: "text.badge.plus") { account.showsSignIn = true }
      }
    }
    .sheet(isPresented: $makesList) {
      ListForm { account.add(slug, to: $0.id) }
    }
  }
}
