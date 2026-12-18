import { useEffect, useState, useMemo } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { createEncryptedBackup, pickBackupFile, restoreEncryptedBackup, shareBackup } from "../backup/backupService";
import { forgetPassphrase, getRememberedPassphrase, rememberPassphrase } from "../backup/passphraseStore";
import {
  deleteDailyBackup,
  getLastDailyBackupError,
  getLastDailyBackupSuccess,
  listDailyBackups,
  runDailyBackupNow,
  shareDailyBackup,
  type DailyBackupRecord
} from "../backup/dailyBackupService";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";

type Props = { onBack: () => void };
const APP_VERSION = "0.1.0";
const RETENTION_DAYS = 7;

export function BackupScreen({ onBack }: Props) {
  const db = useSQLiteContext();
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const [passphrase, setPassphrase] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dailyBackups, setDailyBackups] = useState<DailyBackupRecord[]>([]);
  const [lastDailySuccess, setLastDailySuccess] = useState<string | null>(null);
  const [lastDailyError, setLastDailyError] = useState<string | null>(null);

  const refreshDailyHistory = async () => {
    const [records, lastSuccess, lastError] = await Promise.all([
      listDailyBackups(db),
      getLastDailyBackupSuccess(db),
      getLastDailyBackupError(db)
    ]);
    setDailyBackups(records);
    setLastDailySuccess(lastSuccess);
    setLastDailyError(lastError);
  };

  useEffect(() => {
    void getRememberedPassphrase().then(value => {
      if (value) {
        setPassphrase(value);
        setRemember(true);
      }
    });
    void refreshDailyHistory().catch(loadError => {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    });
  }, [db]);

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
      setMessage(\`Encrypted backup prepared · schema \${manifest.schemaVersion}. In the share sheet, choose Save to Files and select iCloud Drive to keep an off-device copy.\`);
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
      setMessage(\`Restore verified · schema \${manifest.schemaVersion}. Restart the app to reload data.\`);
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

  const onRunDailyBackup = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await persistPreference();
      const record = await runDailyBackupNow(db);
      setMessage(\`Daily backup saved on this device · \${record.local_date}\`);
      await refreshDailyHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      await refreshDailyHistory().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const onShareDailyBackup = async (record: DailyBackupRecord) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await shareDailyBackup(record);
      setMessage("Backup ready to export. Choose Save to Files, then select iCloud Drive for an off-device copy.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const onDeleteDailyBackup = async (record: DailyBackupRecord) => {
    if (busy) return;
    const confirmed = await new Promise<boolean>(resolve => {
      Alert.alert(
        "Delete local backup?",
        \`Delete the \${record.local_date} backup from this iPhone? This does not delete a copy previously saved to Files or iCloud Drive.\`,
        [
          { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
          { text: "Delete local copy", style: "destructive", onPress: () => resolve(true) }
        ]
      );
    });
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await deleteDailyBackup(db, record);
      await refreshDailyHistory();
      setMessage(\`Local backup from \${record.local_date} deleted. Any exported Files/iCloud Drive copy is unchanged.\`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const retainedDayCount = new Set(dailyBackups.map(record => record.local_date)).size;
  const retryAvailable = Boolean(lastDailyError) && remember && passphrase.trim().length > 0;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={onBack} accessibilityRole="button" style={styles.back}>
          <Text style={styles.backText}>‹  More</Text>
        </Pressable>
        <Text style={styles.eyebrow}>DATA SAFETY</Text>
        <Text style={styles.title}>Backup & restore</Text>
        <Text style={styles.subtitle}>Encrypted backups use Argon2id and Secretstream. Your passphrase cannot be recovered if lost.</Text>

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
          <Text style={styles.rememberText}>
            Remember passphrase in iOS Keychain (this device only). Available after the first unlock following reboot, including while locked — required for background backups.
          </Text>
        </Pressable>

        {remember ? (
          <Pressable accessibilityRole="button" onPress={() => { setRemember(false); void forgetPassphrase(); setPassphrase(""); }}>
            <Text style={styles.forget}>Forget remembered passphrase</Text>
          </Pressable>
        ) : null}

        <Pressable disabled={busy} onPress={onBackup} accessibilityRole="button" style={[styles.primary, busy && styles.disabled]}>
          {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Create & export encrypted backup</Text>}
        </Pressable>
        <Text style={styles.dailyCopy}>When the iOS share sheet opens, choose Save to Files → iCloud Drive. MyLife cannot confirm that the file has finished uploading to iCloud.</Text>
        <Pressable disabled={busy} onPress={onRestore} accessibilityRole="button" style={[styles.secondary, busy && styles.disabled]}>
          <Text style={styles.secondaryText}>Restore from Files…</Text>
        </Pressable>

        <View style={styles.dailySection}>
          <Text style={styles.sectionTitle}>Automatic daily backups</Text>
          <Text style={styles.dailyCopy}>
            MyLife requests an iOS background backup window at a 24-hour minimum interval and also checks on app launch. Keep “Remember passphrase” enabled. iOS decides when (or whether) background work runs; this is not an exact-time guarantee.
          </Text>
          <Text style={styles.dailyStatus}>
            Last successful backup: {lastDailySuccess ? new Date(lastDailySuccess).toLocaleString() : "Not yet created"}
          </Text>
          <Text style={styles.dailyStatus}>
            Retained successful days: {retainedDayCount} of {RETENTION_DAYS}
          </Text>
          {lastDailyError ? (
            <Text style={styles.failureStatus}>
              Last automatic failure: {lastDailyError}
              {retryAvailable ? " · Retry available today." : ""}
            </Text>
          ) : null}
          <Pressable disabled={busy || !remember || !passphrase.trim()} onPress={onRunDailyBackup} accessibilityRole="button" style={[styles.secondary, (busy || !remember || !passphrase.trim()) && styles.disabled]}>
            <Text style={styles.secondaryText}>Run daily backup now</Text>
          </Pressable>
          <Text style={styles.historyTitle}>On-device backup history · keeps {RETENTION_DAYS} successful days</Text>
          {dailyBackups.length === 0 ? (
            <Text style={styles.dailyCopy}>No automatic backups yet. The first one is created after the next eligible app launch, or use Run daily backup now.</Text>
          ) : dailyBackups.map(record => (
            <View key={record.id} style={styles.historyRow}>
              <View style={styles.historyCopy}>
                <Text style={styles.historyDate}>{new Date(record.created_at).toLocaleString()}</Text>
                <Text style={styles.historyMeta}>{(record.size_bytes / (1024 * 1024)).toFixed(2)} MB · This iPhone only</Text>
              </View>
              <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={\`Export backup from \${record.local_date} to Files\`} onPress={() => void onShareDailyBackup(record)} style={styles.shareAction}>
                <Text style={styles.shareText}>Export</Text>
              </Pressable>
              <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={\`Delete local backup from \${record.local_date}\`} onPress={() => void onDeleteDailyBackup(record)} style={styles.deleteAction}>
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            </View>
          ))}
        </View>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.footnote}>Automatic backups remain in the app’s local Documents folder. They are not automatically uploaded to iCloud Drive. Use Export and choose Save to Files → iCloud Drive to keep an independent off-device copy. Deleting a local backup does not delete an exported copy. Restore validates the archive before replacing on-device data and keeps a safety copy first. Restart the app after a successful restore.</Text>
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
  dailySection: { marginTop: 10, padding: 16, gap: 11, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  dailyCopy: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  dailyStatus: { color: colors.inkSoft, fontSize: 12, fontWeight: "700" },
  failureStatus: { color: colors.danger, fontSize: 12, lineHeight: 18, fontWeight: "600" },
  historyTitle: { color: colors.ink, fontSize: 13, fontWeight: "800", marginTop: 4 },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  historyCopy: { flex: 1, gap: 3 },
  historyDate: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  historyMeta: { color: colors.textMuted, fontSize: 11 },
  shareAction: { minHeight: 44, minWidth: 52, alignItems: "center", justifyContent: "center" },
  shareText: { color: colors.violet, fontSize: 12, fontWeight: "800" },
  deleteAction: { minHeight: 44, minWidth: 56, alignItems: "center", justifyContent: "center" },
  deleteText: { color: colors.danger, fontSize: 12, fontWeight: "800" },
  message: { color: colors.emerald, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  footnote: { color: colors.textMuted, fontSize: 11, lineHeight: 16 }
});
}
