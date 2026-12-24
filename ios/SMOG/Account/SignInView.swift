import SwiftUI

/// First the email address, then the code we mailed.
struct SignInView: View {
  @Environment(Account.self) private var account
  @Environment(\.dismiss) private var dismiss
  @State private var email = ""
  @State private var code = ""
  @State private var codeSent = false
  @State private var busy = false
  @State private var failure: LocalizedStringResource?

  var body: some View {
    NavigationStack {
      Form {
        if codeSent { codeStep } else { emailStep }
        if let failure {
          Text(failure).foregroundStyle(.red)
        }
      }
      .formStyle(.grouped)
      .disabled(busy)
      .navigationTitle("Inloggen")
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Annuleer", role: .cancel) { dismiss() }
        }
      }
    }
  }

  private var emailStep: some View {
    Section {
      TextField("E-mailadres", text: $email)
        .textContentType(.emailAddress)
        .autocorrectionDisabled()
        #if os(iOS)
          .keyboardType(.emailAddress)
          .textInputAutocapitalization(.never)
        #endif
        .onSubmit(sendCode)
      Button("Stuur me een code", action: sendCode)
        .disabled(!email.contains("@"))
    } footer: {
      Text("We mailen je een code. Heb je nog geen account? Dan maken we er een.")
    }
  }

  private var codeStep: some View {
    Section {
      TextField("Code van 6 cijfers", text: $code)
        .textContentType(.oneTimeCode)
        #if os(iOS)
          .keyboardType(.numberPad)
        #endif
        .onSubmit(signIn)
      Button("Inloggen", action: signIn)
        .disabled(code.isEmpty)
      Button("Nieuwe code of ander e-mailadres") {
        codeSent = false
        code = ""
        failure = nil
      }
    } footer: {
      Text("We stuurden een code naar \(email). Hij werkt 5 minuten.")
    }
  }

  private func sendCode() {
    run {
      try await account.sendCode(email: email)
      codeSent = true
    }
  }

  private func signIn() {
    run { try await account.signIn(email: email, code: code) }
  }

  private func run(_ work: @escaping () async throws -> Void) {
    if busy { return }
    busy = true
    failure = nil
    Task {
      do { try await work() } catch {
        failure = error.text
        AccessibilityNotification.Announcement(String(localized: error.text)).post()
      }
      busy = false
    }
  }
}

struct SignInButton: View {
  @Environment(Account.self) private var account

  var body: some View {
    Button("Inloggen") { account.showsSignIn = true }
  }
}
