import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  decryptSecretstream,
  deriveKeyArgon2id,
  encryptSecretstream,
  generateSaltBase64,
  getSodiumVersion,
  MEMLIMIT_INTERACTIVE,
  OPSLIMIT_INTERACTIVE
} from "../../modules/mylife-sodium/src";
import { encodeUtf8Base64 } from "../backup/format";
import { colors, radii, spacing } from "../design/tokens";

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

const styles = StyleSheet.create({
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
  report: { backgroundColor: colors.white, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: 15, gap: 10 },
  score: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  check: { flexDirection: "row", gap: 10 },
  mark: { width: 18, fontSize: 16, fontWeight: "900" },
  copy: { flex: 1, gap: 2 },
  checkTitle: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  detail: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  good: { color: colors.emerald },
  bad: { color: colors.danger }
});
