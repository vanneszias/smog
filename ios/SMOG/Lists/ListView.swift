import SwiftUI

/// One of my lists.
struct ListView: View {
  let id: MyList.ID

  @Environment(Account.self) private var account
  @Environment(Catalogue.self) private var catalogue
  @Environment(\.dismiss) private var dismiss
  @State private var edits = false
  @State private var asksDelete = false

  var body: some View {
    if let list = account.lists.first(where: { $0.id == id }) {
      WithCatalogue { _ in content(list) }
        .navigationTitle(list.name)
        .toolbar {
          Button("Naam en notities", systemImage: "square.and.pencil") { edits = true }
          #if os(iOS)
            EditButton()
          #endif
        }
        .sheet(isPresented: $edits) { ListForm(list: list) }
    } else {
      ContentUnavailableView("Dit bestaat niet meer.", systemImage: "list.bullet")
    }
  }

  private func content(_ list: MyList) -> some View {
    List {
      let gestures = catalogue.find(list.gestures)
      if let notes = list.notes {
        Section("Notities") { Text(notes) }
      }
      Section("Gebaren") {
        if gestures.isEmpty { Text("Deze lijst is nog leeg.") }
        ForEach(gestures) { gesture in
          NavigationLink(gesture.name, value: gesture)
            // A Mac has no edit mode.
            .contextMenu {
              Button("Verwijder \(gesture.name)", role: .destructive) {
                account.remove(gesture.slug, from: id)
              }
            }
        }
        .onDelete { rows in
          for row in rows { account.remove(gestures[row].slug, from: id) }
        }
        .onMove { rows, target in
          var slugs = gestures.map(\.slug)
          slugs.move(fromOffsets: rows, toOffset: target)
          account.reorder(id, list.gestures.reordered(slugs))
        }
      }
      share(list)
      Section {
        Button("Lijst verwijderen", role: .destructive) { asksDelete = true }
          .confirmationDialog(
            "Lijst verwijderen", isPresented: $asksDelete, titleVisibility: .visible
          ) {
            Button("Ja, verwijder deze lijst", role: .destructive) {
              dismiss()
              account.deleteList(id)
            }
          } message: {
            Text("De lijst verdwijnt voor altijd. De gebaren blijven bestaan.")
          }
      }
    }
    .refreshable { await account.refresh() }
  }

  private func share(_ list: MyList) -> some View {
    Section {
      if let url = list.shareUrl {
        ShareLink("Lijst delen", item: url)
        Button("Stop met delen") { account.stopSharing(id) }
      } else {
        Button("Maak een link") { account.share(id) }
      }
    } header: {
      Text("Lijst delen")
    } footer: {
      Text("Iedereen met de link kan de lijst bekijken, maar niet veranderen.")
    }
  }
}

extension [String] {
  /// Puts the slugs we show in a new order. One we do not know keeps its place:
  /// the server wants all of them back.
  func reordered(_ shown: [String]) -> [String] {
    var next = shown.makeIterator()
    return map { shown.contains($0) ? next.next() ?? $0 : $0 }
  }
}

/// Makes a list, or changes its name and notes.
struct ListForm: View {
  var list: MyList?
  var made: (MyList) -> Void = { _ in }

  @Environment(Account.self) private var account
  @Environment(\.dismiss) private var dismiss
  @State private var name = ""
  @State private var notes = ""
  @State private var busy = false
  @State private var failure: LocalizedStringResource?

  var body: some View {
    NavigationStack {
      Form {
        TextField("Naam", text: $name)
          .limit($name, to: 80)
        TextField("Notities", text: $notes, axis: .vertical)
          .limit($notes, to: 280)
        if let failure {
          Text(failure).foregroundStyle(.red)
        }
      }
      .formStyle(.grouped)
      .navigationTitle(list == nil ? "Nieuwe lijst" : "Naam en notities")
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Annuleer", role: .cancel) { dismiss() }
        }
        ToolbarItem(placement: .confirmationAction) {
          Button("Bewaren") { Task { await save() } }
            .disabled(busy || name.trimmingCharacters(in: .whitespaces).isEmpty)
        }
      }
    }
    .onAppear {
      name = list?.name ?? ""
      notes = list?.notes ?? ""
    }
  }

  private func save() async {
    busy = true
    failure = nil
    do {
      if let list {
        try await account.updateList(list.id, name: name, notes: notes)
      } else {
        made(try await account.createList(name: name, notes: notes))
      }
      dismiss()
    } catch {
      failure = error.text
      AccessibilityNotification.Announcement(String(localized: error.text)).post()
    }
    busy = false
  }
}
