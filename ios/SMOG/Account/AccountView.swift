import SwiftUI

struct AccountView: View {
  @Environment(Account.self) private var account
  @State private var asksDelete = false

  var body: some View {
    NavigationStack {
      Group {
        if account.isSignedIn { form } else { signedOut }
      }
      .navigationTitle("Account")
    }
  }

  private var signedOut: some View {
    ContentUnavailableView {
      Label("Account", systemImage: "person.crop.circle")
    } description: {
      Text("We mailen je een code. Heb je nog geen account? Dan maken we er een.")
    } actions: {
      SignInButton()
      LegalLinks()
    }
  }

  private var form: some View {
    Form {
      if let user = account.user {
        // A new answer of the server fills the fields again.
        ProfileSection(user: user).id(user)
      }
      Section {
        Button("Uitloggen") { Task { await account.signOut() } }
      }
      Section {
        Button("Account verwijderen", role: .destructive) { asksDelete = true }
          .confirmationDialog(
            "Account verwijderen", isPresented: $asksDelete, titleVisibility: .visible
          ) {
            Button("Ja, verwijder mijn account", role: .destructive) {
              Task { await account.deleteAccount() }
            }
          } message: {
            deleteHelp
          }
      } footer: {
        deleteHelp
      }
      Section { LegalLinks() }
    }
    .formStyle(.grouped)
  }

  private var deleteHelp: Text {
    Text(
      "Je account, favorieten en lijsten verdwijnen voor altijd. Links naar je lijsten werken niet meer."
    )
  }
}

/// Both stores want these in the app. The site shows them in the language of the browser.
private struct LegalLinks: View {
  var body: some View {
    Link("Privacy", destination: API.privacy)
    Link("Voorwaarden", destination: API.terms)
  }
}

private struct ProfileSection: View {
  let user: User

  @Environment(Account.self) private var account
  @State private var name: String
  @State private var locale: String

  init(user: User) {
    self.user = user
    _name = State(initialValue: user.name ?? "")
    _locale = State(initialValue: user.locale)
  }

  var body: some View {
    Section {
      LabeledContent("E-mailadres", value: user.email)
      LabeledContent("Naam") {
        TextField("Naam", text: $name)
          .labelsHidden()
          .multilineTextAlignment(.trailing)
          .textContentType(.name)
          .limit($name, to: 80)
      }
      Picker("Taal", selection: $locale) {
        // Every language in its own words.
        Text(verbatim: "Nederlands").tag("nl")
        Text(verbatim: "English").tag("en")
        Text(verbatim: "Français").tag("fr")
      }
      Button("Bewaren") {
        Task { await account.updateUser(name: name, locale: locale) }
      }
      .disabled(name == user.name ?? "" && locale == user.locale)
    } footer: {
      Text("Dit is de taal van je account. De app volgt de taal van je toestel.")
    }
  }
}

extension View {
  /// The server counts the same way, and refuses longer texts.
  func limit(_ text: Binding<String>, to max: Int) -> some View {
    onChange(of: text.wrappedValue) {
      while text.wrappedValue.utf16.count > max { text.wrappedValue.removeLast() }
    }
  }
}
