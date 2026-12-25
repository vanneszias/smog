import AuthenticationServices
import SwiftUI

/// The same size for both. Apple comes first: it may not stand out less than the others.
struct WebSignInButtons: View {
  let signIn: (WebSignIn.Provider) -> Void

  @Environment(\.colorScheme) private var colorScheme
  /// Grows with the text size of the device.
  @ScaledMetric private var height = 44.0

  var body: some View {
    VStack(spacing: 12) {
      AppleButton(style: colorScheme == .dark ? .white : .black, cornerRadius: height / 2) {
        signIn(.apple)
      }
      // The style of this button cannot change, so we make a new one.
      .id(colorScheme)
      .frame(height: height)
      Button {
        signIn(.google)
      } label: {
        googleLabel
      }
      .buttonStyle(.plain)
    }
    // The button of Apple does not get wider.
    .frame(maxWidth: 375)
    // Else the corners of the form cut off ours.
    .padding(.vertical, 6)
    .frame(maxWidth: .infinity)
  }

  /// The colors and the logo are what Google asks for, light and dark.
  private var googleLabel: some View {
    HStack(spacing: 12) {
      Image("google").resizable().frame(width: height * 0.45, height: height * 0.45)
      Text("Ga door met Google")
        // Looks as big as the text of Apple.
        .font(.system(size: height * 0.375, weight: .medium))
        .foregroundStyle(Color(red: 0.12, green: 0.12, blue: 0.12))
        .lineLimit(1)
        .minimumScaleFactor(0.5)
    }
    .padding(.horizontal, 16)
    .frame(maxWidth: .infinity)
    .frame(height: height)
    .background(.white, in: .capsule)
    .overlay {
      Capsule().strokeBorder(Color(red: 0.45, green: 0.47, blue: 0.46))
    }
    .contentShape(.capsule)
  }
}

/// Apple's own button, so the look, the text and VoiceOver are right in every language.
/// SwiftUI's `SignInWithAppleButton` always starts the native sign-in. This one only tells us.
private struct AppleButton {
  let style: ASAuthorizationAppleIDButton.Style
  let cornerRadius: Double
  let action: () -> Void

  final class Coordinator: NSObject {
    var action: () -> Void = {}
    @objc func tap() { action() }
  }

  func makeCoordinator() -> Coordinator { Coordinator() }

  private func update(_ button: ASAuthorizationAppleIDButton, _ context: Context) {
    context.coordinator.action = action
    button.cornerRadius = cornerRadius
    button.isEnabled = context.environment.isEnabled
  }
}

#if os(iOS)
  extension AppleButton: UIViewRepresentable {
    func makeUIView(context: Context) -> ASAuthorizationAppleIDButton {
      let button = ASAuthorizationAppleIDButton(type: .continue, style: style)
      button.addTarget(
        context.coordinator, action: #selector(Coordinator.tap), for: .touchUpInside)
      return button
    }

    func updateUIView(_ button: ASAuthorizationAppleIDButton, context: Context) {
      update(button, context)
    }
  }
#else
  extension AppleButton: NSViewRepresentable {
    func makeNSView(context: Context) -> ASAuthorizationAppleIDButton {
      let button = ASAuthorizationAppleIDButton(type: .continue, style: style)
      button.target = context.coordinator
      button.action = #selector(Coordinator.tap)
      return button
    }

    func updateNSView(_ button: ASAuthorizationAppleIDButton, context: Context) {
      update(button, context)
    }
  }
#endif
