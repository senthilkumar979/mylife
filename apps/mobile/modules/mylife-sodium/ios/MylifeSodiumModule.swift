import ExpoModulesCore
import Foundation
import Clibsodium

public class MylifeSodiumModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MylifeSodium")

    OnCreate {
      sodium_init()
    }

    AsyncFunction("getVersion") { () -> String in
      if let pointer = sodium_version_string() {
        return String(cString: pointer)
      }
      return "unknown"
    }

    AsyncFunction("generateSaltBase64") { () -> String in
      var salt = [UInt8](repeating: 0, count: Int(crypto_pwhash_saltbytes()))
      randombytes_buf(&salt, salt.count)
      return Data(salt).base64EncodedString()
    }

    AsyncFunction("deriveKeyArgon2id") { (password: String, saltBase64: String, opsLimit: Int, memLimit: Int) -> String in
      guard let saltData = Data(base64Encoded: saltBase64), saltData.count == crypto_pwhash_saltbytes() else {
        throw Exception(name: "InvalidSalt", description: "Salt must be base64 of crypto_pwhash_saltbytes length")
      }
      var key = [UInt8](repeating: 0, count: 32)
      let passwordBytes = Array(password.utf8)
      let result = passwordBytes.withUnsafeBufferPointer { passPtr -> Int32 in
        guard let passwordAddress = passPtr.baseAddress else {
          return -1
        }
        return saltData.withUnsafeBytes { saltPtr -> Int32 in
          guard let saltAddress = saltPtr.bindMemory(to: UInt8.self).baseAddress else {
            return -1
          }
          return crypto_pwhash(
            &key,
            UInt64(key.count),
            passwordAddress,
            UInt64(passwordBytes.count),
            saltAddress,
            UInt64(opsLimit),
            size_t(memLimit),
            crypto_pwhash_alg_argon2id13()
          )
        }
      }
      if result != 0 {
        throw Exception(name: "Argon2Failed", description: "Argon2id key derivation failed")
      }
      return Data(key).base64EncodedString()
    }

    AsyncFunction("encryptSecretstream") { (keyBase64: String, plaintextBase64: String, aadBase64: String) -> [String: Any] in
      guard let keyData = Data(base64Encoded: keyBase64), keyData.count == 32 else {
        throw Exception(name: "InvalidKey", description: "Key must be 32-byte base64")
      }
      guard let plaintext = Data(base64Encoded: plaintextBase64) else {
        throw Exception(name: "InvalidPlaintext", description: "Plaintext must be base64")
      }
      let aad = Data(base64Encoded: aadBase64) ?? Data()
      var state = crypto_secretstream_xchacha20poly1305_state()
      var header = [UInt8](repeating: 0, count: Int(crypto_secretstream_xchacha20poly1305_headerbytes()))
      let initResult = keyData.withUnsafeBytes { keyPtr -> Int32 in
        guard let keyAddress = keyPtr.bindMemory(to: UInt8.self).baseAddress else {
          return -1
        }
        return crypto_secretstream_xchacha20poly1305_init_push(&state, &header, keyAddress)
      }
      if initResult != 0 {
        throw Exception(name: "InitPushFailed", description: "Unable to init Secretstream push")
      }
      var cipher = [UInt8](repeating: 0, count: plaintext.count + Int(crypto_secretstream_xchacha20poly1305_abytes()))
      var cipherLength: UInt64 = 0
      let pushResult = plaintext.withUnsafeBytes { plainPtr -> Int32 in
        aad.withUnsafeBytes { aadPtr -> Int32 in
          let plainAddress = plainPtr.bindMemory(to: UInt8.self).baseAddress
          let aadAddress = aadPtr.bindMemory(to: UInt8.self).baseAddress
          return crypto_secretstream_xchacha20poly1305_push(
            &state,
            &cipher,
            &cipherLength,
            plainAddress,
            UInt64(plaintext.count),
            aadAddress,
            UInt64(aad.count),
            crypto_secretstream_xchacha20poly1305_tag_final()
          )
        }
      }
      if pushResult != 0 {
        throw Exception(name: "EncryptFailed", description: "Secretstream encrypt failed")
      }
      return [
        "headerBase64": Data(header).base64EncodedString(),
        "ciphertextBase64": Data(cipher.prefix(Int(cipherLength))).base64EncodedString()
      ]
    }

    AsyncFunction("decryptSecretstream") { (keyBase64: String, headerBase64: String, ciphertextBase64: String, aadBase64: String) -> String in
      guard let keyData = Data(base64Encoded: keyBase64), keyData.count == 32 else {
        throw Exception(name: "InvalidKey", description: "Key must be 32-byte base64")
      }
      guard let header = Data(base64Encoded: headerBase64), header.count == crypto_secretstream_xchacha20poly1305_headerbytes() else {
        throw Exception(name: "InvalidHeader", description: "Invalid Secretstream header")
      }
      guard let ciphertext = Data(base64Encoded: ciphertextBase64) else {
        throw Exception(name: "InvalidCiphertext", description: "Ciphertext must be base64")
      }
      let aad = Data(base64Encoded: aadBase64) ?? Data()
      var state = crypto_secretstream_xchacha20poly1305_state()
      let initResult = keyData.withUnsafeBytes { keyPtr -> Int32 in
        header.withUnsafeBytes { headerPtr -> Int32 in
          guard
            let headerAddress = headerPtr.bindMemory(to: UInt8.self).baseAddress,
            let keyAddress = keyPtr.bindMemory(to: UInt8.self).baseAddress
          else {
            return -1
          }
          return crypto_secretstream_xchacha20poly1305_init_pull(&state, headerAddress, keyAddress)
        }
      }
      if initResult != 0 {
        throw Exception(name: "InitPullFailed", description: "Unable to init Secretstream pull")
      }
      let maxPlain = max(0, ciphertext.count - Int(crypto_secretstream_xchacha20poly1305_abytes()))
      var message = [UInt8](repeating: 0, count: maxPlain)
      var messageLength: UInt64 = 0
      var tag: UInt8 = 0
      let pullResult = ciphertext.withUnsafeBytes { cipherPtr -> Int32 in
        aad.withUnsafeBytes { aadPtr -> Int32 in
          let cipherAddress = cipherPtr.bindMemory(to: UInt8.self).baseAddress
          let aadAddress = aadPtr.bindMemory(to: UInt8.self).baseAddress
          return crypto_secretstream_xchacha20poly1305_pull(
            &state,
            &message,
            &messageLength,
            &tag,
            cipherAddress,
            UInt64(ciphertext.count),
            aadAddress,
            UInt64(aad.count)
          )
        }
      }
      if pullResult != 0 {
        throw Exception(name: "DecryptFailed", description: "Authentication failed or ciphertext corrupted")
      }
      if tag != crypto_secretstream_xchacha20poly1305_tag_final() {
        throw Exception(name: "MissingFinal", description: "Stream did not end with FINAL tag")
      }
      return Data(message.prefix(Int(messageLength))).base64EncodedString()
    }

    AsyncFunction("encryptFileSecretstream") { (keyBase64: String, inputPath: String, outputPath: String, aadBase64: String, chunkSize: Int) -> [String: Any] in
      guard let keyData = Data(base64Encoded: keyBase64), keyData.count == 32 else {
        throw Exception(name: "InvalidKey", description: "Key must be 32-byte base64")
      }
      guard let input = try? Data(contentsOf: URL(fileURLWithPath: inputPath)) else {
        throw Exception(name: "ReadFailed", description: "Unable to read input file")
      }
      let aad = Data(base64Encoded: aadBase64) ?? Data()
      let size = max(16 * 1024, min(chunkSize, 1024 * 1024))
      var state = crypto_secretstream_xchacha20poly1305_state()
      var header = [UInt8](repeating: 0, count: Int(crypto_secretstream_xchacha20poly1305_headerbytes()))
      let initResult = keyData.withUnsafeBytes { keyPtr -> Int32 in
        guard let keyAddress = keyPtr.bindMemory(to: UInt8.self).baseAddress else {
          return -1
        }
        return crypto_secretstream_xchacha20poly1305_init_push(&state, &header, keyAddress)
      }
      if initResult != 0 {
        throw Exception(name: "InitPushFailed", description: "Unable to init Secretstream push")
      }
      var out = Data()
      out.append(Data(header))
      var offset = 0
      var chunks = 0
      while offset < input.count {
        let end = min(offset + size, input.count)
        let slice = Array(input[offset..<end])
        let isFinal = end >= input.count
        var cipher = [UInt8](repeating: 0, count: slice.count + Int(crypto_secretstream_xchacha20poly1305_abytes()))
        var cipherLength: UInt64 = 0
        let tag = isFinal ? crypto_secretstream_xchacha20poly1305_tag_final() : crypto_secretstream_xchacha20poly1305_tag_message()
        let pushResult = slice.withUnsafeBufferPointer { slicePtr -> Int32 in
          aad.withUnsafeBytes { aadPtr -> Int32 in
            let aadAddress = aadPtr.bindMemory(to: UInt8.self).baseAddress
            return crypto_secretstream_xchacha20poly1305_push(
              &state,
              &cipher,
              &cipherLength,
              slicePtr.baseAddress,
              UInt64(slice.count),
              aadAddress,
              UInt64(aad.count),
              tag
            )
          }
        }
        if pushResult != 0 {
          throw Exception(name: "EncryptFailed", description: "Chunk encrypt failed")
        }
        var length = UInt32(cipherLength).bigEndian
        withUnsafeBytes(of: &length) { out.append(contentsOf: $0) }
        out.append(Data(cipher.prefix(Int(cipherLength))))
        chunks += 1
        offset = end
      }
      do {
        try out.write(to: URL(fileURLWithPath: outputPath), options: .atomic)
      } catch {
        throw Exception(name: "WriteFailed", description: "Unable to write ciphertext file")
      }
      return [
        "headerBase64": Data(header).base64EncodedString(),
        "chunkCount": chunks,
        "bytesWritten": out.count
      ]
    }

    AsyncFunction("decryptFileSecretstream") { (keyBase64: String, inputPath: String, outputPath: String, aadBase64: String) -> [String: Any] in
      guard let keyData = Data(base64Encoded: keyBase64), keyData.count == 32 else {
        throw Exception(name: "InvalidKey", description: "Key must be 32-byte base64")
      }
      guard let input = try? Data(contentsOf: URL(fileURLWithPath: inputPath)) else {
        throw Exception(name: "ReadFailed", description: "Unable to read ciphertext file")
      }
      let aad = Data(base64Encoded: aadBase64) ?? Data()
      let headerBytes = Int(crypto_secretstream_xchacha20poly1305_headerbytes())
      guard input.count > headerBytes + 4 else {
        throw Exception(name: "Truncated", description: "Ciphertext file too short")
      }
      let header = Array(input[0..<headerBytes])
      var state = crypto_secretstream_xchacha20poly1305_state()
      let initResult = keyData.withUnsafeBytes { keyPtr -> Int32 in
        header.withUnsafeBufferPointer { headerPtr -> Int32 in
          guard
            let headerAddress = headerPtr.baseAddress,
            let keyAddress = keyPtr.bindMemory(to: UInt8.self).baseAddress
          else {
            return -1
          }
          return crypto_secretstream_xchacha20poly1305_init_pull(&state, headerAddress, keyAddress)
        }
      }
      if initResult != 0 {
        throw Exception(name: "InitPullFailed", description: "Unable to init Secretstream pull")
      }
      var offset = headerBytes
      var plain = Data()
      var sawFinal = false
      var chunks = 0
      let finalTag = crypto_secretstream_xchacha20poly1305_tag_final()
      while offset < input.count {
        guard offset + 4 <= input.count else {
          throw Exception(name: "Truncated", description: "Missing chunk length")
        }
        let length = Int(input[offset..<offset + 4].withUnsafeBytes { $0.load(as: UInt32.self).bigEndian })
        offset += 4
        guard length > 0, offset + length <= input.count else {
          throw Exception(name: "Truncated", description: "Incomplete ciphertext chunk")
        }
        let cipher = Array(input[offset..<offset + length])
        offset += length
        let maxPlain = max(0, cipher.count - Int(crypto_secretstream_xchacha20poly1305_abytes()))
        var message = [UInt8](repeating: 0, count: maxPlain)
        var messageLength: UInt64 = 0
        var tag: UInt8 = 0
        let pullResult = cipher.withUnsafeBufferPointer { cipherPtr -> Int32 in
          aad.withUnsafeBytes { aadPtr -> Int32 in
            let aadAddress = aadPtr.bindMemory(to: UInt8.self).baseAddress
            return crypto_secretstream_xchacha20poly1305_pull(
              &state,
              &message,
              &messageLength,
              &tag,
              cipherPtr.baseAddress,
              UInt64(cipher.count),
              aadAddress,
              UInt64(aad.count)
            )
          }
        }
        if pullResult != 0 {
          throw Exception(name: "DecryptFailed", description: "Authentication failed")
        }
        plain.append(Data(message.prefix(Int(messageLength))))
        chunks += 1
        if tag == finalTag {
          sawFinal = true
          break
        }
      }
      guard sawFinal else {
        throw Exception(name: "MissingFinal", description: "Stream ended without FINAL tag")
      }
      guard offset == input.count else {
        throw Exception(name: "TrailingBytes", description: "Unexpected bytes after FINAL chunk")
      }
      do {
        try plain.write(to: URL(fileURLWithPath: outputPath), options: .atomic)
      } catch {
        throw Exception(name: "WriteFailed", description: "Unable to write plaintext file")
      }
      return ["chunkCount": chunks, "bytesWritten": plain.count]
    }
  }
}
