import CryptoKit
import Foundation

#if NEXT
let build = "N+1"
#else
let build = "N"
#endif

struct Stored: Codable { let blob: Data; let ephemeral: Data; let sealed: Data }

let words = CommandLine.arguments
let file = URL(fileURLWithPath: words[2])
let secret = Data((0..<32).map { UInt8(truncatingIfNeeded: $0 * 13 + 5) })

func say(_ step: String, _ note: String) { print("{\"build\":\"\(build)\",\"step\":\"\(step)\",\"note\":\"\(note)\"}") }
func wrapping(_ shared: SharedSecret) -> SymmetricKey { shared.hkdfDerivedSymmetricKey(using: SHA256.self, salt: Data(), sharedInfo: Data("ownmcp-probe".utf8), outputByteCount: 32) }

say("available", "\(SecureEnclave.isAvailable)")
do {
  if words[1] == "create" {
    let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly, .privateKeyUsage, nil)!
    let key = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access)
    let ephemeral = P256.KeyAgreement.PrivateKey()
    let sealed = try AES.GCM.seal(secret, using: wrapping(ephemeral.sharedSecretFromKeyAgreement(with: key.publicKey)))
    try JSONEncoder().encode(Stored(blob: key.dataRepresentation, ephemeral: ephemeral.publicKey.rawRepresentation, sealed: sealed.combined!)).write(to: file)
    say("create", "written")
  } else {
    let stored = try JSONDecoder().decode(Stored.self, from: Data(contentsOf: file))
    let key = try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: stored.blob)
    let shared = try key.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(rawRepresentation: stored.ephemeral))
    let opened = try AES.GCM.open(AES.GCM.SealedBox(combined: stored.sealed), using: wrapping(shared))
    say("read", opened == secret ? "key matches" : "key differs")
  }
} catch {
  say(words[1], "error \(error)".replacingOccurrences(of: "\"", with: "'"))
  exit(1)
}
