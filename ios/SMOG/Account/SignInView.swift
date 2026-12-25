import AuthenticationServices
import SwiftUI

/// With Apple or Google, or with an email address and then the code we mailed.
struct SignInView: View {
  @Environment(Account.self) private var account
  @Environment(\.dismiss) private var dismiss
  @Environment(\.webAuthenticationSession) private var webSession
  @State private var email = ""
  @State private var code = ""
  @State private var codeSent = false
  @State private var work: Task<Void, Never>?
  @State private var failure: LocalizedStringResource?

  var body: some View {
    NavigationStack {
      Form {
        if codeSent {
          codeStep
        } else {
          Section { WebSignInButtons(signIn: signIn) }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())
          emailStep
          Section { LegalLinks() }
        }
        if let failure {
          Text(failure).foregroundStyle(.red)
        }
      }
      .formStyle(.grouped)
      .disabled(work != nil)
      .navigationTitle("Inloggen")
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Annuleer", role: .cancel) {
            work?.cancel()
            dismiss()
          }
        }
      }
    }
    // Else the work goes on without a way to stop it.
    .interactiveDismissDisabled(work != nil)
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

  private func signIn(with provider: WebSignIn.Provider) {
    run {
      try await account.signIn(with: provider) {
        try await webSession.authenticate(using: $0, callbackURLScheme: "smog")
      }
    }
  }

  /// One thing at a time: a second tap does nothing.
  private func run(_ job: @escaping () async throws -> Void) {
    if work != nil { return }
    failure = nil
    work = Task {
      do {
        try await job()
      } catch is CancellationError {
      } catch ASWebAuthenticationSessionError.canceledLogin {
      } catch {
        failure = error.text
        AccessibilityNotification.Announcement(String(localized: error.text)).post()
      }
      work = nil
    }
  }
}

struct SignInButton: View {
  @Environment(Account.self) private var account

  var body: some View {
    Button("Inloggen") { account.showsSignIn = true }
  }
}
