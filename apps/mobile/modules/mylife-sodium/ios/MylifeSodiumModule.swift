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
      guard let decodedKey = Data(base64Encoded: keyBase64), decodedKey.count == 32 else {
        throw Exception(name: "InvalidKey", description: "Key must be 32-byte base64")
      }
      let inputURL = URL(fileURLWithPath: inputPath)
      let outputURL = URL(fileURLWithPath: outputPath)
      let aad = Data(base64Encoded: aadBase64) ?? Data()
      let size = max(16 * 1024, min(chunkSize, 1024 * 1024))
      guard FileManager.default.createFile(atPath: outputPath, contents: nil) else {
        throw Exception(name: "WriteFailed", description: "Unable to create ciphertext file")
      }
      let input: FileHandle
      let output: FileHandle
      do {
        input = try FileHandle(forReadingFrom: inputURL)
        output = try FileHandle(forWritingTo: outputURL)
      } catch {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "FileOpenFailed", description: "Unable to open backup files")
      }
      defer {
        try? input.close()
        try? output.close()
      }

      var key = [UInt8](decodedKey)
      defer { key.withUnsafeMutableBufferPointer { sodium_memzero($0.baseAddress, $0.count) } }
      var state = crypto_secretstream_xchacha20poly1305_state()
      defer { withUnsafeMutableBytes(of: &state) { sodium_memzero($0.baseAddress, $0.count) } }
      var header = [UInt8](repeating: 0, count: Int(crypto_secretstream_xchacha20poly1305_headerbytes()))
      let initResult = key.withUnsafeBufferPointer { keyPtr -> Int32 in
        guard let keyAddress = keyPtr.baseAddress else { return -1 }
        return crypto_secretstream_xchacha20poly1305_init_push(&state, &header, keyAddress)
      }
      guard initResult == 0 else {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "InitPushFailed", description: "Unable to init Secretstream push")
      }

      var bytesWritten = 0
      var chunkCount = 0
      do {
        try output.write(contentsOf: Data(header))
        bytesWritten += header.count
        var current = try input.read(upToCount: size) ?? Data()
        if current.isEmpty {
          // A zero-byte final message gives empty files an authenticated terminator.
          current = Data()
        }
        var hasProcessedEmptyInput = false
        while !current.isEmpty || !hasProcessedEmptyInput {
          let next = try input.read(upToCount: size) ?? Data()
          let isFinal = next.isEmpty
          var cipher = [UInt8](repeating: 0, count: current.count + Int(crypto_secretstream_xchacha20poly1305_abytes()))
          var cipherLength: UInt64 = 0
          let tag = isFinal ? crypto_secretstream_xchacha20poly1305_tag_final() : crypto_secretstream_xchacha20poly1305_tag_message()
          let pushResult = current.withUnsafeBytes { plainPtr -> Int32 in
            aad.withUnsafeBytes { aadPtr -> Int32 in
              return crypto_secretstream_xchacha20poly1305_push(
                &state,
                &cipher,
                &cipherLength,
                plainPtr.bindMemory(to: UInt8.self).baseAddress,
                UInt64(current.count),
                aadPtr.bindMemory(to: UInt8.self).baseAddress,
                UInt64(aad.count),
                tag
              )
            }
          }
          guard pushResult == 0 else {
            throw Exception(name: "EncryptFailed", description: "Chunk encrypt failed")
          }
          var frameLength = UInt32(cipherLength).bigEndian
          var frame = Data()
          withUnsafeBytes(of: &frameLength) { frame.append(contentsOf: $0) }
          frame.append(contentsOf: cipher.prefix(Int(cipherLength)))
          try output.write(contentsOf: frame)
          bytesWritten += frame.count
          chunkCount += 1
          hasProcessedEmptyInput = true
          current = next
          if isFinal { break }
        }
        try output.synchronize()
      } catch {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "EncryptWriteFailed", description: "Unable to stream encrypted backup")
      }
      return [
        "headerBase64": Data(header).base64EncodedString(),
        "chunkCount": chunkCount,
        "bytesWritten": bytesWritten
      ]
    }

    AsyncFunction("decryptFileSecretstream") { (keyBase64: String, inputPath: String, outputPath: String, aadBase64: String) -> [String: Any] in
      guard let decodedKey = Data(base64Encoded: keyBase64), decodedKey.count == 32 else {
        throw Exception(name: "InvalidKey", description: "Key must be 32-byte base64")
      }
      let inputURL = URL(fileURLWithPath: inputPath)
      let outputURL = URL(fileURLWithPath: outputPath)
      let aad = Data(base64Encoded: aadBase64) ?? Data()
      let headerBytes = Int(crypto_secretstream_xchacha20poly1305_headerbytes())
      let overhead = Int(crypto_secretstream_xchacha20poly1305_abytes())
      let maxFrameBytes = 1024 * 1024 + overhead
      let input: FileHandle
      do {
        input = try FileHandle(forReadingFrom: inputURL)
      } catch {
        throw Exception(name: "ReadFailed", description: "Unable to open ciphertext file")
      }
      defer { try? input.close() }

      let outputCreated = FileManager.default.createFile(atPath: outputPath, contents: nil)
      guard outputCreated, let output = try? FileHandle(forWritingTo: outputURL) else {
        throw Exception(name: "WriteFailed", description: "Unable to create plaintext staging file")
      }
      defer { try? output.close() }

      var key = [UInt8](decodedKey)
      defer { key.withUnsafeMutableBufferPointer { sodium_memzero($0.baseAddress, $0.count) } }
      var state = crypto_secretstream_xchacha20poly1305_state()
      defer { withUnsafeMutableBytes(of: &state) { sodium_memzero($0.baseAddress, $0.count) } }
      guard let headerData = try? input.read(upToCount: headerBytes), headerData.count == headerBytes else {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "Truncated", description: "Ciphertext stream header is incomplete")
      }
      let initResult = key.withUnsafeBufferPointer { keyPtr -> Int32 in
        guard let keyAddress = keyPtr.baseAddress else { return -1 }
        return headerData.withUnsafeBytes { headerPtr -> Int32 in
          guard let headerAddress = headerPtr.bindMemory(to: UInt8.self).baseAddress else { return -1 }
          return crypto_secretstream_xchacha20poly1305_init_pull(&state, headerAddress, keyAddress)
        }
      }
      guard initResult == 0 else {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "InitPullFailed", description: "Unable to init Secretstream pull")
      }

      var chunks = 0
      var bytesWritten = 0
      var sawFinal = false
      let finalTag = crypto_secretstream_xchacha20poly1305_tag_final()
      do {
        while true {
          let lengthData = try input.read(upToCount: 4) ?? Data()
          if lengthData.isEmpty { break }
          guard lengthData.count == 4 else {
            throw Exception(name: "Truncated", description: "Missing chunk length")
          }
          let b = [UInt8](lengthData)
          let frameLength = (Int(b[0]) << 24) | (Int(b[1]) << 16) | (Int(b[2]) << 8) | Int(b[3])
          guard frameLength >= overhead, frameLength <= maxFrameBytes else {
            throw Exception(name: "InvalidFrame", description: "Ciphertext chunk length is outside supported bounds")
          }
          guard let cipher = try input.read(upToCount: frameLength), cipher.count == frameLength else {
            throw Exception(name: "Truncated", description: "Incomplete ciphertext chunk")
          }
          let maxPlain = frameLength - overhead
          var message = [UInt8](repeating: 0, count: maxPlain)
          var messageLength: UInt64 = 0
          var tag: UInt8 = 0
          let pullResult = cipher.withUnsafeBytes { cipherPtr -> Int32 in
            aad.withUnsafeBytes { aadPtr -> Int32 in
              return crypto_secretstream_xchacha20poly1305_pull(
                &state,
                &message,
                &messageLength,
                &tag,
                cipherPtr.bindMemory(to: UInt8.self).baseAddress,
                UInt64(cipher.count),
                aadPtr.bindMemory(to: UInt8.self).baseAddress,
                UInt64(aad.count)
              )
            }
          }
          guard pullResult == 0 else {
            throw Exception(name: "DecryptFailed", description: "Authentication failed")
          }
          try output.write(contentsOf: Data(message.prefix(Int(messageLength))))
          bytesWritten += Int(messageLength)
          chunks += 1
          if tag == finalTag {
            sawFinal = true
            break
          }
        }
        guard sawFinal else {
          throw Exception(name: "MissingFinal", description: "Stream ended without FINAL tag")
        }
        let trailing = try input.read(upToCount: 1) ?? Data()
        guard trailing.isEmpty else {
          throw Exception(name: "TrailingBytes", description: "Unexpected bytes after FINAL chunk")
        }
        try output.synchronize()
      } catch {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "DecryptStreamFailed", description: "Unable to authenticate and stream the backup")
      }
      return ["chunkCount": chunks, "bytesWritten": bytesWritten]
    }

    AsyncFunction("prependBytesToFile") { (prefixBase64: String, inputPath: String, outputPath: String) -> Void in
      guard let prefix = Data(base64Encoded: prefixBase64) else { throw Exception(name: "InvalidPrefix", description: "Prefix must be base64") }
      let inputURL = URL(fileURLWithPath: inputPath)
      let outputURL = URL(fileURLWithPath: outputPath)
      try? FileManager.default.removeItem(at: outputURL)
      guard FileManager.default.createFile(atPath: outputPath, contents: nil),
            let input = try? FileHandle(forReadingFrom: inputURL),
            let output = try? FileHandle(forWritingTo: outputURL) else {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "FileOpenFailed", description: "Unable to open payload files")
      }
      defer { try? input.close(); try? output.close() }
      do {
        try output.write(contentsOf: prefix)
        while true {
          let chunk = try input.read(upToCount: 1024 * 1024) ?? Data()
          if chunk.isEmpty { break }
          try output.write(contentsOf: chunk)
        }
        try output.synchronize()
      } catch {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "FileCopyFailed", description: "Unable to stream payload file")
      }
    }

    AsyncFunction("extractBackupPayload") { (inputPath: String, databasePath: String) -> String in
      let inputURL = URL(fileURLWithPath: inputPath)
      let outputURL = URL(fileURLWithPath: databasePath)
      guard let input = try? FileHandle(forReadingFrom: inputURL) else { throw Exception(name: "ReadFailed", description: "Unable to open decrypted payload") }
      defer { try? input.close() }
      let lengthData = try input.read(upToCount: 4) ?? Data()
      guard lengthData.count == 4 else { throw Exception(name: "InvalidPayload", description: "Backup payload manifest length is missing") }
      let b = [UInt8](lengthData)
      let manifestLength = (Int(b[0]) << 24) | (Int(b[1]) << 16) | (Int(b[2]) << 8) | Int(b[3])
      guard manifestLength > 0, manifestLength <= 64 * 1024,
            let manifest = try input.read(upToCount: manifestLength), manifest.count == manifestLength else {
        throw Exception(name: "InvalidPayload", description: "Backup payload manifest is invalid")
      }
      try? FileManager.default.removeItem(at: outputURL)
      guard FileManager.default.createFile(atPath: databasePath, contents: nil),
            let output = try? FileHandle(forWritingTo: outputURL) else {
        throw Exception(name: "WriteFailed", description: "Unable to create restored database")
      }
      defer { try? output.close() }
      do {
        while true {
          let chunk = try input.read(upToCount: 1024 * 1024) ?? Data()
          if chunk.isEmpty { break }
          try output.write(contentsOf: chunk)
        }
        try output.synchronize()
      } catch {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "FileCopyFailed", description: "Unable to extract restored database")
      }
      return manifest.base64EncodedString()
    }

    AsyncFunction("packBackupContainer") { (headerBase64: String, encryptedPayloadPath: String, outputPath: String) -> Void in
      guard let header = Data(base64Encoded: headerBase64), !header.isEmpty, header.count <= 16 * 1024 else {
        throw Exception(name: "InvalidHeader", description: "Backup envelope header is invalid")
      }
      var prefix = Data("MYLIFEBAK".utf8)
      var headerLength = UInt32(header.count).bigEndian
      withUnsafeBytes(of: &headerLength) { prefix.append(contentsOf: $0) }
      prefix.append(header)
      let inputURL = URL(fileURLWithPath: encryptedPayloadPath)
      let outputURL = URL(fileURLWithPath: outputPath)
      try? FileManager.default.removeItem(at: outputURL)
      guard FileManager.default.createFile(atPath: outputPath, contents: nil),
            let input = try? FileHandle(forReadingFrom: inputURL),
            let output = try? FileHandle(forWritingTo: outputURL) else {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "FileOpenFailed", description: "Unable to create backup container")
      }
      defer { try? input.close(); try? output.close() }
      do {
        try output.write(contentsOf: prefix)
        while true {
          let chunk = try input.read(upToCount: 1024 * 1024) ?? Data()
          if chunk.isEmpty { break }
          try output.write(contentsOf: chunk)
        }
        try output.synchronize()
      } catch {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "ContainerWriteFailed", description: "Unable to write backup container")
      }
    }

    AsyncFunction("unpackBackupContainer") { (containerPath: String, encryptedPayloadPath: String) -> String in
      let inputURL = URL(fileURLWithPath: containerPath)
      let outputURL = URL(fileURLWithPath: encryptedPayloadPath)
      guard let input = try? FileHandle(forReadingFrom: inputURL) else { throw Exception(name: "ReadFailed", description: "Unable to open backup container") }
      defer { try? input.close() }
      let magic = try input.read(upToCount: 9) ?? Data()
      guard String(data: magic, encoding: .utf8) == "MYLIFEBAK" else { throw Exception(name: "InvalidContainer", description: "Not a MyLife binary backup") }
      let lengthData = try input.read(upToCount: 4) ?? Data()
      guard lengthData.count == 4 else { throw Exception(name: "InvalidContainer", description: "Backup header length is missing") }
      let b = [UInt8](lengthData)
      let headerLength = (Int(b[0]) << 24) | (Int(b[1]) << 16) | (Int(b[2]) << 8) | Int(b[3])
      guard headerLength > 0, headerLength <= 16 * 1024,
            let header = try input.read(upToCount: headerLength), header.count == headerLength else {
        throw Exception(name: "InvalidContainer", description: "Backup header length is invalid")
      }
      try? FileManager.default.removeItem(at: outputURL)
      guard FileManager.default.createFile(atPath: encryptedPayloadPath, contents: nil),
            let output = try? FileHandle(forWritingTo: outputURL) else {
        throw Exception(name: "WriteFailed", description: "Unable to create encrypted staging file")
      }
      defer { try? output.close() }
      do {
        while true {
          let chunk = try input.read(upToCount: 1024 * 1024) ?? Data()
          if chunk.isEmpty { break }
          try output.write(contentsOf: chunk)
        }
        try output.synchronize()
      } catch {
        try? FileManager.default.removeItem(at: outputURL)
        throw Exception(name: "ContainerReadFailed", description: "Unable to extract encrypted payload")
      }
      return header.base64EncodedString()
    }
  }
}