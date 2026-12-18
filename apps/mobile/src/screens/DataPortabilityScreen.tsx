import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { AppText } from "../components/AppText";
import { exportMyLifeData, shareExportFile } from "../dataPortability/exportService";
import {
  applyExportImport,
  loadExportDocument,
  pickExportFile,
  previewExportImport
} from "../dataPortability/importService";
import type { ImportApplyResult, ImportPreview, MyLifeExportDocument } from "../dataPortability/types";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";
import { useHaptics } from "../design/useHaptics";

type Props = { onBack: () => void };

export function DataPortabilityScreen({ onBack }: Props) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const haptics = useHaptics();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [document, setDocument] = useState<MyLifeExportDocument | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportApplyResult | null>(null);

  const onExport = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { uri, document: exported } = await exportMyLifeData(db);
      await shareExportFile(uri);
      setMessage(
        `Export ready · schema ${exported.databaseSchemaVersion} · ${exported.data.books.length} books · ${exported.data.attachments.length} attachments`
      );
      haptics.success();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      haptics.warning();
    } finally {
      setBusy(false);
    }
  };

  const onPickAndPreview = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setResult(null);
    try {
      const uri = await pickExportFile();
      const loaded = await loadExportDocument(uri);
      const mergePreview = await previewExportImport(db, loaded, "merge");
      setDocument(loaded);
      setPreview(mergePreview);
      setMessage(
        `Preview ready · format v${loaded.formatVersion} · import ${mergePreview.counts.wouldImport}, skip ${mergePreview.counts.wouldSkip}, reject ${mergePreview.counts.wouldReject}`
      );
      haptics.selection();
    } catch (err) {
      setDocument(null);
      setPreview(null);
      setError(err instanceof Error ? err.message : String(err));
      haptics.warning();
    } finally {
      setBusy(false);
    }
  };

  const confirmReplace = () =>
    new Promise<boolean>(resolve => {
      Alert.alert(
        "Replace all MyLife data?",
        "This deletes routines, books, expenses, tasks and related records on this device, then loads the file. Encrypted backup history and your remembered passphrase are kept. This cannot be undone.",
        [
          { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
          { text: "Replace all", style: "destructive", onPress: () => resolve(true) }
        ]
      );
    });

  const runApply = async (mode: "merge" | "replace") => {
    if (busy || !document) return;
    if (mode === "replace") {
      const confirmed = await confirmReplace();
      if (!confirmed) {
        setMessage("Replace cancelled.");
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const applied = await applyExportImport(db, document, mode);
      setResult(applied);
      setPreview(await previewExportImport(db, document, "merge"));
      setMessage(
        `${mode === "merge" ? "Merge" : "Replace"} complete · imported ${applied.imported}, skipped ${applied.skipped}, rejected ${applied.rejected}. Restart the app if lists look stale.`
      );
      haptics.success();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      haptics.warning();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to More"
          style={styles.back}
        >
          <AppText variant="callout" tone="violet" weight="700">
            ‹  More
          </AppText>
        </Pressable>

        <AppText variant="eyebrow" tone="violet">
          DATA PORTABILITY
        </AppText>
        <AppText variant="display" weight="800">
          Export & import
        </AppText>
        <AppText variant="callout" tone="muted">
          Create a versioned JSON copy of your MyLife data, or import one from another device. This is separate from encrypted backups.
        </AppText>

        <Pressable
          disabled={busy}
          onPress={() => void onExport()}
          accessibilityRole="button"
          style={[styles.primary, busy && styles.disabled]}
        >
          {busy ? (
            <ActivityIndicator color={colors.onBrand} />
          ) : (
            <AppText variant="callout" weight="800" style={{ color: colors.onBrand }}>
              Export MyLife data
            </AppText>
          )}
        </Pressable>

        <Pressable
          disabled={busy}
          onPress={() => void onPickAndPreview()}
          accessibilityRole="button"
          style={[styles.secondary, busy && styles.disabled]}
        >
          <AppText variant="callout" weight="700">
            Preview import…
          </AppText>
        </Pressable>

        {preview && document ? (
          <View style={styles.card}>
            <AppText variant="title" weight="800">
              Import preview
            </AppText>
            <AppText variant="caption" tone="muted">
              Exported {new Date(document.exportedAt).toLocaleString()} · schema {document.databaseSchemaVersion} · {document.timezone}
            </AppText>
            <AppText variant="callout" weight="700">
              Would import {preview.counts.wouldImport}
            </AppText>
            <AppText variant="callout" weight="700">
              Would skip {preview.counts.wouldSkip}
            </AppText>
            <AppText variant="callout" weight="700" tone={preview.counts.wouldReject > 0 ? "danger" : "default"}>
              Would reject {preview.counts.wouldReject}
            </AppText>
            {preview.decisions.filter(item => item.action === "reject").slice(0, 5).map(item => (
              <AppText key={`${item.collection}:${item.id}`} variant="caption" tone="danger">
                {item.collection} · {item.id}: {item.reason}
              </AppText>
            ))}

            <Pressable
              disabled={busy}
              onPress={() => void runApply("merge")}
              accessibilityRole="button"
              style={[styles.secondary, busy && styles.disabled]}
            >
              <AppText variant="callout" weight="700">
                Merge into this device
              </AppText>
            </Pressable>
            <Pressable
              disabled={busy}
              onPress={() => void runApply("replace")}
              accessibilityRole="button"
              style={[styles.danger, busy && styles.disabled]}
            >
              <AppText variant="callout" weight="800" style={{ color: colors.danger }}>
                Replace all data…
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {result ? (
          <View style={styles.card}>
            <AppText variant="title" weight="800">
              Import result
            </AppText>
            <AppText variant="callout">
              Mode: {result.mode} · imported {result.imported} · skipped {result.skipped} · rejected {result.rejected}
            </AppText>
          </View>
        ) : null}

        {message ? (
          <AppText variant="caption" tone="emerald">
            {message}
          </AppText>
        ) : null}
        {error ? (
          <AppText variant="caption" tone="danger">
            {error}
          </AppText>
        ) : null}

        <AppText variant="caption" tone="muted">
          Exports never include your backup passphrase or encrypted daily backup history. Merge keeps existing records and skips duplicate IDs. Replace requires confirmation and rolls back if the import fails.
        </AppText>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas },
    content: {
      paddingHorizontal: spacing.page,
      paddingTop: 14,
      paddingBottom: 40,
      gap: 12
    },
    back: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
    primary: {
      backgroundColor: colors.brand,
      borderRadius: radii.control,
      minHeight: 50,
      alignItems: "center",
      justifyContent: "center"
    },
    secondary: {
      borderRadius: radii.control,
      minHeight: 50,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface
    },
    danger: {
      borderRadius: radii.control,
      minHeight: 50,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.danger,
      backgroundColor: colors.surface
    },
    disabled: { opacity: 0.6 },
    card: {
      marginTop: 4,
      padding: 16,
      gap: 10,
      borderRadius: radii.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface
    }
  });
}
