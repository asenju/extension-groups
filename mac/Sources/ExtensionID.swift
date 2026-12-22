import CryptoKit
import Foundation

/// The ID Chrome gives an unpacked extension: a hash of the manifest's public key, or of
/// the folder's absolute path when there is no key. Returns nil if the key is not plain base64.
func extensionID(manifest: [String: Any], path: String) -> String? {
    var source = Data(path.utf8)
    if let key = manifest["key"] {
        guard let text = key as? String, let bytes = Data(base64Encoded: text), !bytes.isEmpty else { return nil }
        source = bytes
    }
    let alphabet = Array("abcdefghijklmnop")
    return String(SHA256.hash(data: source).prefix(16)
        .flatMap { [alphabet[Int($0 >> 4)], alphabet[Int($0 & 15)]] })
}
