import { useEffect, useState, useMemo } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { createEncryptedBackup, pickBackupFile, restoreEncryptedBackup, shareBackup } from "../backup/backupService";
import { forgetPassphrase, getRememberedPassphrase, rememberPassphrase } from "../backup/passphraseStore";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";

type Props = { onBack: () => void };
const APP_VERSION = "0.1.0";

export function BackupScreen({ onBack }: Props) {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const [passphrase, setPassphrase] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getRememberedPassphrase().then(value => {
      if (value) {
        setPassphrase(value);
        setRemember(true);
      }
    });
  }, []);

  const persistPreference = async () => {
    if (remember) await rememberPassphrase(passphrase);
    else await forgetPassphrase();
  };

  const onBackup = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { uri, manifest } = await createEncryptedBackup(passphrase, APP_VERSION);
      await persistPreference();
      await shareBackup(uri);
      setMessage(`Backup ready · schema ${manifest.schemaVersion} · ${manifest.createdAt}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const runRestore = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const fileUri = await pickBackupFile();
      const confirmed = await new Promise<boolean>(resolve => {
        Alert.alert(
          "Replace on-device data?",
          "Restore overwrites the live database after integrity checks. A safety copy is kept first.",
          [
            { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
            { text: "Restore", style: "destructive", onPress: () => resolve(true) }
          ]
        );
      });
      if (!confirmed) {
        setMessage("Restore cancelled.");
        return;
      }
      const manifest = await restoreEncryptedBackup(fileUri, passphrase);
      await persistPreference();
      setMessage(`Restore verified · schema ${manifest.schemaVersion}. Restart the app to reload data.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const onRestore = () => {
    if (busy) return;
    void runRestore();
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={onBack} accessibilityRole="button" style={styles.back}>
          <Text style={styles.backText}>‹  More</Text>
        </Pressable>
        <Text style={styles.eyebrow}>DATA SAFETY</Text>
        <Text style={styles.title}>Backup & restore</Text>
        <Text style={styles.subtitle}>Encrypted local backups use Argon2id and Secretstream. Your passphrase cannot be recovered if lost.</Text>

        <Text style={styles.label}>Passphrase</Text>
        <TextInput
          value={passphrase}
          onChangeText={setPassphrase}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Enter a strong passphrase"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          accessibilityLabel="Backup passphrase"
        />

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: remember }}
          onPress={() => setRemember(value => !value)}
          style={styles.rememberRow}
        >
          <Text style={styles.checkbox}>{remember ? "☑" : "☐"}</Text>
          <Text style={styles.rememberText}>Remember passphrase in iOS Keychain (this device only)</Text>
        </Pressable>

        {remember ? (
          <Pressable accessibilityRole="button" onPress={() => { setRemember(false); void forgetPassphrase(); setPassphrase(""); }}>
            <Text style={styles.forget}>Forget remembered passphrase</Text>
          </Pressable>
        ) : null}

        <Pressable disabled={busy} onPress={onBackup} accessibilityRole="button" style={[styles.primary, busy && styles.disabled]}>
          {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Create encrypted backup</Text>}
        </Pressable>
        <Pressable disabled={busy} onPress={onRestore} accessibilityRole="button" style={[styles.secondary, busy && styles.disabled]}>
          <Text style={styles.secondaryText}>Restore from file…</Text>
        </Pressable>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.footnote}>Restore replaces the on-device database after integrity checks. A safety copy is kept as mylife-pre-restore-safety.db, with previous book covers in mylife-pre-restore-book-covers/.</Text>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 14, paddingBottom: 40, gap: 12 },
  back: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  backText: { color: colors.violet, fontSize: 15, fontWeight: "700" },
  eyebrow: { color: colors.violet, fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  title: { color: colors.ink, fontSize: 27, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  label: { color: colors.ink, fontSize: 12, fontWeight: "700", marginTop: 4 },
  input: {
    minHeight: 48,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    color: colors.ink
  },
  rememberRow: { flexDirection: "row", gap: 10, alignItems: "flex-start", minHeight: 44 },
  checkbox: { color: colors.violet, fontSize: 18, lineHeight: 22 },
  rememberText: { flex: 1, color: colors.inkSoft, fontSize: 12, lineHeight: 18 },
  forget: { color: colors.danger, fontSize: 12, fontWeight: "700" },
  primary: { backgroundColor: colors.violet, borderRadius: radii.control, minHeight: 50, alignItems: "center", justifyContent: "center" },
  primaryText: { color: colors.white, fontSize: 14, fontWeight: "800" },
  secondary: { borderRadius: radii.control, minHeight: 50, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  secondaryText: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  disabled: { opacity: 0.6 },
  message: { color: colors.emerald, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  footnote: { color: colors.textMuted, fontSize: 11, lineHeight: 16 }
});
}

