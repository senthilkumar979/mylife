# MyLife backup encryption format decision

**Decision status:** User-approved direction; a native libsodium Secretstream prototype is implemented. Production approval remains pending physical-device validation, bounded-memory verification, interoperability fixtures and security review.  
**Decision:** Use libsodium `crypto_secretstream_xchacha20poly1305` as the preferred authenticated streaming construction for encrypted backups. Retain one-shot XChaCha20-Poly1305 only as a fallback if Secretstream cannot pass the required gates.

## Why Secretstream

- Backup payloads may grow as MyLife accumulates SQLite data and attachments.
- Chunked processing supports bounded-memory pipelines on iOS.
- Each message is authenticated; the receiver must verify the final tag to establish stream completion.
- The construction supports authenticated additional data and automatic rekeying.
- It preserves the XChaCha20-Poly1305 family while using a streaming protocol.

The current repository contains a native Expo module exposing Argon2id and Secretstream file APIs. Simulator build/fixture evidence is documented in `BACKUP_CRYPTO_POC.md`; physical-device benchmarks and native/browser interoperability remain unverified. Do not infer production approval from the prototype.

## Cryptographic envelope direction

1. Build the logical backup payload (manifest, SQLite snapshot, attachments and checksums).
2. Compress before encryption.
3. Derive a 256-bit key from the user-managed passphrase with Argon2id.
4. Initialize Secretstream with the derived key; store the generated Secretstream header in the versioned outer envelope.
5. Authenticate canonical envelope metadata as additional authenticated data for every Secretstream message, using exactly the same bytes during decryption.
6. Encrypt a sequence of bounded chunks. Use MESSAGE tags for ordinary chunks and exactly one FINAL tag for the last chunk. Do not write data after FINAL.
7. Persist the Secretstream header, framed ciphertext chunks and explicit stream length/framing metadata.
8. During restore, decrypt into isolated staging only. Require successful authentication of every chunk and exactly one valid FINAL at the end; reject truncation, missing final tag, malformed framing and trailing bytes.
9. Only after stream finalization, validate the archive end record, paths, sizes, checksums, manifest, SQLite integrity and attachment relationships.
10. Create a safety backup and activate the restored dataset only after every validation succeeds.

The exact binary framing, canonical AAD encoding, maximum chunk size, chunk-size policy, outer header fields and format version must be specified in the POC report before implementation. Do not improvise serialization or concatenate ambiguous variable-length fields.

## Required POC and benchmark gates

- Pin and review an actively maintained native React Native binding that exposes Secretstream and Argon2id.
- Build with Expo SDK 58 / React Native 0.88 / New Architecture on a physical iPhone.
- Verify native Secretstream encrypt/decrypt and buffer ownership/zeroization.
- Select and review a browser-compatible Secretstream implementation; do not assume WebCrypto or a generic libsodium package exposes the API.
- Pass native-to-browser and browser-to-native deterministic test fixtures.
- Test wrong passphrase, altered envelope/AAD/chunk, reordered/duplicated/missing chunks, truncation, missing/invalid FINAL, appended bytes after FINAL, empty stream and oversized/malformed frame.
- Benchmark 10 MB, 100 MB and 500 MB compressed payloads; test 64 KiB, 256 KiB and 1 MiB chunks; five measured runs after warm-up.
- Record encryption/decryption time, peak resident memory, CPU time, output size, first-byte latency and failure behaviour. Benchmark Argon2id separately.
- Proposed targets: no memory growth proportional to total archive size; 500 MB fixture completes without memory termination; encryption/decryption no more than 25% slower than one-shot for comparable workloads, unless the memory/reliability benefit justifies the measured difference.
- No plaintext is committed to the active database or restore destination until final authentication and all archive checks pass.

## Fallback rule

If no maintained native/browser implementation passes the required gates, stop. Present the evidence and propose one-shot XChaCha20-Poly1305 as a separately versioned fallback with a strict maximum archive size and measured memory ceiling. Do not silently downgrade or mix the two constructions in one format version.

## Current status

Architecture decision approved. Library selection, binary format freeze, benchmarks, native build, browser interoperability and runtime validation remain pending. No production backup/restore code is implemented.
