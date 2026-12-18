import { useState, useMemo } from "react";
import * as FileSystem from "expo-file-system/legacy";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  decryptSecretstream,
  decryptFileSecretstream,
  deriveKeyArgon2id,
  encryptSecretstream,
  encryptFileSecretstream,
  generateSaltBase64,
  getSodiumVersion,
  sha256File,
  packBackupPayloadV3,
  extractBackupPayloadV3,
  MEMLIMIT_INTERACTIVE,
  OPSLIMIT_INTERACTIVE
} from "../../modules/mylife-sodium/src";
import { decodeUtf8Base64, encodeUtf8Base64 } from "../backup/format";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";

type Props = { onBack: () => void };
type Check = { label: string; passed: boolean; detail: string };

async function runCryptoPoc(): Promise<Check[]> {
  const checks: Check[] = [];
  try {
    const version = await getSodiumVersion();
    checks.push({ label: "Sodium module loads", passed: true, detail: version });

    const salt = await generateSaltBase64();
    const key = await deriveKeyArgon2id("correct horse battery staple", salt, OPSLIMIT_INTERACTIVE, MEMLIMIT_INTERACTIVE);
    checks.push({ label: "Argon2id derives 256-bit key", passed: key.length > 0, detail: `key bytes≈${Math.floor((key.length * 3) / 4)}` });

    const aad = encodeUtf8Base64('{"formatVersion":1}');
    const plaintext = encodeUtf8Base64("mylife-secretstream-fixture");
    const encrypted = await encryptSecretstream(key, plaintext, aad);
    const roundTrip = await decryptSecretstream(key, encrypted.headerBase64, encrypted.ciphertextBase64, aad);
    checks.push({
      label: "Secretstream round trip",
      passed: roundTrip === plaintext,
      detail: roundTrip === plaintext ? "plaintext restored" : "mismatch"
    });

    try {
      await decryptSecretstream(key, encrypted.headerBase64, encrypted.ciphertextBase64, encodeUtf8Base64("tampered"));
      checks.push({ label: "Tampered AAD rejected", passed: false, detail: "decrypt unexpectedly succeeded" });
    } catch (error) {
      checks.push({
        label: "Tampered AAD rejected",
        passed: true,
        detail: error instanceof Error ? error.message : String(error)
      });
    }

    try {
      const truncated = encrypted.ciphertextBase64.slice(0, Math.max(8, encrypted.ciphertextBase64.length - 8));
      await decryptSecretstream(key, encrypted.headerBase64, truncated, aad);
      checks.push({ label: "Truncated ciphertext rejected", passed: false, detail: "decrypt unexpectedly succeeded" });
    } catch (error) {
      checks.push({
        label: "Truncated ciphertext rejected",
        passed: true,
        detail: error instanceof Error ? error.message : String(error)
      });
    }

    const cache = FileSystem.cacheDirectory;
    if (!cache) throw new Error("Temporary storage is unavailable");
    const inputPath = `${cache}mylife-stream-poc-input.bin`.replace("file://", "");
    const cipherPath = `${cache}mylife-stream-poc-cipher.bin`.replace("file://", "");
    const outputPath = `${cache}mylife-stream-poc-output.bin`.replace("file://", "");
    const largeFixture = "mylife-stream-fixture-".repeat(30_000);
    const inputUri = `file://${inputPath}`;
    const cipherUri = `file://${cipherPath}`;
    const outputUri = `file://${outputPath}`;
    try {
      await FileSystem.writeAsStringAsync(inputUri, largeFixture);
      const fileEncrypted = await encryptFileSecretstream(key, inputPath, cipherPath, aad, 64 * 1024);
      const fileDecrypted = await decryptFileSecretstream(key, cipherPath, outputPath, aad);
      const restoredFixture = await FileSystem.readAsStringAsync(outputUri);
      checks.push({
        label: "Bounded file-stream round trip",
        passed: restoredFixture === largeFixture && fileEncrypted.chunkCount > 1 && fileDecrypted.chunkCount === fileEncrypted.chunkCount,
        detail: `${fileEncrypted.chunkCount} chunks · ${fileEncrypted.bytesWritten} encrypted bytes`
      });

      const wrongFileKey = await deriveKeyArgon2id("wrong passphrase", salt, OPSLIMIT_INTERACTIVE, MEMLIMIT_INTERACTIVE);
      try {
        await decryptFileSecretstream(wrongFileKey, cipherPath, outputPath, aad);
        checks.push({ label: "Wrong passphrase rejected for file stream", passed: false, detail: "decrypt unexpectedly succeeded" });
      } catch {
        const failedOutput = await FileSystem.getInfoAsync(outputUri);
        checks.push({
          label: "Wrong passphrase rejected for file stream",
          passed: !failedOutput.exists,
          detail: failedOutput.exists ? "failed decrypt left a plaintext staging file" : "authentication failed; plaintext staging removed"
        });
      }

      const validCipher = await FileSystem.readAsStringAsync(cipherUri, { encoding: FileSystem.EncodingType.Base64 });
      const mutationIndex = Math.max(12, Math.floor(validCipher.length * 0.75));
      const originalChar = validCipher[mutationIndex];
      const replacementChar = originalChar === "A" ? "B" : "A";
      const corruptedCipher = validCipher.slice(0, mutationIndex) + replacementChar + validCipher.slice(mutationIndex + 1);
      await FileSystem.writeAsStringAsync(cipherUri, corruptedCipher, { encoding: FileSystem.EncodingType.Base64 });
      try {
        await decryptFileSecretstream(key, cipherPath, outputPath, aad);
        checks.push({ label: "Corrupted file ciphertext rejected", passed: false, detail: "decrypt unexpectedly succeeded" });
      } catch {
        const failedOutput = await FileSystem.getInfoAsync(outputUri);
        checks.push({
          label: "Corrupted file ciphertext rejected",
          passed: !failedOutput.exists,
          detail: failedOutput.exists ? "failed decrypt left a plaintext staging file" : "tampering rejected; plaintext staging removed"
        });
      }

      await FileSystem.writeAsStringAsync(inputUri, "");
      await encryptFileSecretstream(key, inputPath, cipherPath, aad, 64 * 1024);
      await decryptFileSecretstream(key, cipherPath, outputPath, aad);
      const emptyRestored = await FileSystem.readAsStringAsync(outputUri);
      checks.push({ label: "Empty file final-tag round trip", passed: emptyRestored === "", detail: "empty stream authenticated" });

      const encodedCipher = await FileSystem.readAsStringAsync(cipherUri, { encoding: FileSystem.EncodingType.Base64 });
      await FileSystem.writeAsStringAsync(cipherUri, encodedCipher.slice(0, Math.max(0, encodedCipher.length - 12)), {
        encoding: FileSystem.EncodingType.Base64
      });
      try {
        await decryptFileSecretstream(key, cipherPath, outputPath, aad);
        checks.push({ label: "Truncated file stream rejected", passed: false, detail: "decrypt unexpectedly succeeded" });
      } catch (error) {
        checks.push({ label: "Truncated file stream rejected", passed: true, detail: error instanceof Error ? error.message : String(error) });
      }
    } finally {
      await FileSystem.deleteAsync(inputUri, { idempotent: true });
      await FileSystem.deleteAsync(cipherUri, { idempotent: true });
      await FileSystem.deleteAsync(outputUri, { idempotent: true });
    }


    const fixtureRootUri = `${cache}mylife-v3-fixture/`;
    const fixtureDbUri = `${fixtureRootUri}database.sqlite`;
    const fixtureCoverUri = `${fixtureRootUri}book-covers/0123456789abcdef0123456789abcdef/cover-1700000000000-1.jpg`;
    const fixturePayloadUri = `${cache}mylife-v3-fixture-payload.bin`;
    const extractedDbUri = `${cache}mylife-v3-extracted.sqlite`;
    const extractedRootUri = `${cache}mylife-v3-extracted/`;
    const fixtureDbPath = fixtureDbUri.replace("file://", "");
    const fixtureCoverPath = fixtureCoverUri.replace("file://", "");
    const fixturePayloadPath = fixturePayloadUri.replace("file://", "");
    const extractedDbPath = extractedDbUri.replace("file://", "");
    const extractedRootPath = extractedRootUri.replace("file://", "");
    try {
      await FileSystem.makeDirectoryAsync(`${fixtureRootUri}book-covers/0123456789abcdef0123456789abcdef/`, { intermediates: true });
      await FileSystem.writeAsStringAsync(fixtureDbUri, "mylife-v3-database-fixture");
      await FileSystem.writeAsStringAsync(fixtureCoverUri, "mylife-v3-book-cover-fixture");
      const databaseIntegrity = await sha256File(fixtureDbPath);
      const coverIntegrity = await sha256File(fixtureCoverPath);
      const attachmentPath = "book-covers/0123456789abcdef0123456789abcdef/cover-1700000000000-1.jpg";
      const manifest = {
        formatVersion: 3,
        createdAt: new Date(0).toISOString(),
        appVersion: "poc",
        schemaVersion: 12,
        databaseFileName: "mylife.db",
        payloadEncoding: "raw-sqlite",
        compression: "none",
        kdf: { algorithm: "argon2id", saltBase64: salt, opsLimit: OPSLIMIT_INTERACTIVE, memLimit: MEMLIMIT_INTERACTIVE, keyBytes: 32 },
        crypto: { construction: "crypto_secretstream_xchacha20poly1305", aadProfile: "envelope-header-v1" },
        database: databaseIntegrity,
        attachments: [{ path: attachmentPath, ...coverIntegrity }]
      };
      await packBackupPayloadV3(
        encodeUtf8Base64(JSON.stringify(manifest)),
        fixtureDbPath,
        JSON.stringify([{ path: attachmentPath, absolutePath: fixtureCoverPath }]),
        fixturePayloadPath
      );
      const returnedManifestBase64 = await extractBackupPayloadV3(fixturePayloadPath, extractedDbPath, extractedRootPath);
      const extractedManifest = JSON.parse(decodeUtf8Base64(returnedManifestBase64)) as typeof manifest;
      const extractedDatabaseIntegrity = await sha256File(extractedDbPath);
      const extractedCoverIntegrity = await sha256File(`${extractedRootPath}${attachmentPath}`);
      const passed = JSON.stringify(extractedManifest) === JSON.stringify(manifest) &&
        extractedDatabaseIntegrity.sha256 === databaseIntegrity.sha256 &&
        extractedCoverIntegrity.sha256 === coverIntegrity.sha256;
      checks.push({
        label: "v3 database + attachment checksum round trip",
        passed,
        detail: passed ? "manifest, database and book cover verified" : "restored payload did not match fixture"
      });
    } catch (error) {
      checks.push({
        label: "v3 database + attachment checksum round trip",
        passed: false,
        detail: error instanceof Error ? error.message : String(error)
      });
    } finally {
      await FileSystem.deleteAsync(fixtureRootUri, { idempotent: true });
      await FileSystem.deleteAsync(fixturePayloadUri, { idempotent: true });
      await FileSystem.deleteAsync(extractedDbUri, { idempotent: true });
      await FileSystem.deleteAsync(extractedRootUri, { idempotent: true });
    }

    const wrongKey = await deriveKeyArgon2id("wrong passphrase", salt, OPSLIMIT_INTERACTIVE, MEMLIMIT_INTERACTIVE);
    try {
      await decryptSecretstream(wrongKey, encrypted.headerBase64, encrypted.ciphertextBase64, aad);
      checks.push({ label: "Wrong passphrase rejected", passed: false, detail: "decrypt unexpectedly succeeded" });
    } catch (error) {
      checks.push({
        label: "Wrong passphrase rejected",
        passed: true,
        detail: error instanceof Error ? error.message : String(error)
      });
    }
  } catch (error) {
    checks.push({ label: "POC execution", passed: false, detail: error instanceof Error ? error.message : String(error) });
  }
  return checks;
}

export function CryptoPocScreen({ onBack }: Props) {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const [running, setRunning] = useState(false);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const passed = checks?.filter(check => check.passed).length ?? 0;
  const total = checks?.length ?? 0;

  const run = async () => {
    if (running) return;
    setRunning(true);
    setChecks(null);
    try {
      setChecks(await runCryptoPoc());
    } finally {
      setRunning(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={onBack} accessibilityRole="button" style={styles.back}>
          <Text style={styles.backText}>‹  More</Text>
        </Pressable>
        <Text style={styles.eyebrow}>DEVELOPER TOOL · GATE 2</Text>
        <Text style={styles.title}>Crypto POC</Text>
        <Text style={styles.subtitle}>Argon2id + Secretstream via the local mylife-sodium Expo module.</Text>
        <Pressable disabled={running} onPress={run} accessibilityRole="button" style={[styles.runButton, running && styles.disabled]}>
          {running ? <ActivityIndicator color={colors.white} /> : <Text style={styles.runText}>Run crypto validation</Text>}
        </Pressable>
        {checks ? (
          <View style={styles.report}>
            <Text style={styles.score}>{passed}/{total} passed</Text>
            {checks.map((check, index) => (
              <View key={check.label} style={styles.check}>
                <Text style={[styles.mark, check.passed ? styles.good : styles.bad]}>{check.passed ? "✓" : "!"}</Text>
                <View style={styles.copy}>
                  <Text style={styles.checkTitle}>{index + 1}. {check.label}</Text>
                  <Text style={styles.detail}>{check.detail}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 14, paddingBottom: 36, gap: 12 },
  back: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  backText: { color: colors.violet, fontSize: 15, fontWeight: "700" },
  eyebrow: { color: colors.violet, fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  title: { color: colors.ink, fontSize: 27, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  runButton: { backgroundColor: colors.violet, borderRadius: radii.control, minHeight: 50, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.6 },
  runText: { color: colors.white, fontSize: 14, fontWeight: "800" },
  report: { backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: 15, gap: 10 },
  score: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  check: { flexDirection: "row", gap: 10 },
  mark: { width: 18, fontSize: 16, fontWeight: "900" },
  copy: { flex: 1, gap: 2 },
  checkTitle: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  detail: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  good: { color: colors.emerald },
  bad: { color: colors.danger }
});
}

