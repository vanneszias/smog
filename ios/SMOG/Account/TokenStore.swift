import Foundation
import Security

/// Where the token lives. Tests use one in memory.
struct TokenStore {
  var read: () -> String?
  /// Nil deletes it.
  var write: (String?) -> Void

  /// Only on this device, never in iCloud or on a new phone.
  /// On a Mac this needs a build signed by our team. Without that nothing is saved,
  /// and you are signed in until the app closes.
  static let keychain = TokenStore(
    read: {
      var found: CFTypeRef?
      let query = item.merging([kSecReturnData: true]) { $1 }
      guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess else { return nil }
      return (found as? Data).map { String(decoding: $0, as: UTF8.self) }
    },
    write: { token in
      SecItemDelete(item as CFDictionary)
      guard let token else { return }
      let new = item.merging([
        kSecValueData: Data(token.utf8),
        kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      ]) { $1 }
      SecItemAdd(new as CFDictionary, nil)
    })

  private static var item: [CFString: Any] {
    [
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: "be.zias.smog",
      kSecAttrAccount: "token",
      kSecUseDataProtectionKeychain: true,
    ]
  }
}
