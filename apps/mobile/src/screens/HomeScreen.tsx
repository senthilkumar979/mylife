import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { SurfaceCard } from "../components/SurfaceCard";
import { colors, spacing } from "../design/tokens";
import {
  createQuickCapture,
  listQuickCaptures,
  updateQuickCaptureStatus,
  type QuickCapture,
  type QuickCaptureStatus,
  type QuickCaptureType
} from "../database/repository";
import { syncTodayWidget } from "../widgets/syncTodayWidget";

const CAPTURE_TYPES: { value: QuickCaptureType; label: string }[] = [
  { value: "thought", label: "Thought" },
  { value: "idea", label: "Idea" },
  { value: "quote", label: "Quote" },
  { value: "task", label: "Task" },
  { value: "bookNote", label: "Book note" }
];

const TYPE_LABELS: Record<QuickCaptureType, string> = {
  idea: "IDEA",
  thought: "THOUGHT",
  quote: "QUOTE",
  task: "TASK",
  bookNote: "BOOK NOTE"
};

export function HomeScreen() {
  const db = useSQLiteContext();
  const [captures, setCaptures] = useState<QuickCapture[]>([]);
  const [content, setContent] = useState("");
  const [selectedType, setSelectedType] = useState<QuickCaptureType>("thought");
  const [viewStatus, setViewStatus] = useState<QuickCaptureStatus>("inbox");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setCaptures(await listQuickCaptures(db, viewStatus));
      await syncTodayWidget(db);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load captures.");
    } finally {
      setLoading(false);
    }
  }, [db, viewStatus]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveCapture = async () => {
    if (!content.trim() || saving) return;
    try {
      setSaving(true);
      await createQuickCapture(db, content, selectedType);
      setContent("");
      Keyboard.dismiss();
      if (viewStatus !== "inbox") setViewStatus("inbox");
      else await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save capture.");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (item: QuickCapture, status: QuickCaptureStatus) => {
    try {
      await updateQuickCaptureStatus(db, item.id, status);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update capture.");
    }
  };

  const statusLabel = viewStatus === "inbox" ? "Inbox" : "Processed";

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>MYLIFE</Text>
      <Text style={styles.title}>Quick capture</Text>
      <Text style={styles.subtitle}>Save it now. Organise it when you have time.</Text>

      <SurfaceCard style={styles.composer} accent={colors.violet}>
        <TextInput
          accessibilityLabel="Capture content"
          multiline
          maxLength={5000}
          placeholder="What's on your mind?"
          placeholderTextColor={colors.textMuted}
          value={content}
          onChangeText={setContent}
          style={styles.input}
          textAlignVertical="top"
          returnKeyType="default"
        />
        <View style={styles.typeRow}>
          {CAPTURE_TYPES.map((type) => {
            const selected = selectedType === type.value;
            return (
              <Pressable
                key={type.value}
                accessibilityRole="button"
                accessibilityLabel={`Capture type: ${type.label}`}
                accessibilityState={{ selected }}
                onPress={() => setSelectedType(type.value)}
                style={[styles.typeChip, selected && styles.typeChipSelected]}
              >
                <Text style={[styles.typeText, selected && styles.typeTextSelected]}>
                  {type.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !content.trim() || saving }}
          disabled={!content.trim() || saving}
          onPress={saveCapture}
          style={[styles.saveButton, (!content.trim() || saving) && styles.saveButtonDisabled]}
        >
          <Text style={styles.saveButtonText}>{saving ? "Saving…" : "Save capture"}</Text>
        </Pressable>
      </SurfaceCard>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>{statusLabel}</Text>
        <View style={styles.filterRow}>
          {(["inbox", "processed"] as const).map((status) => (
            <Pressable
              key={status}
              accessibilityRole="button"
              accessibilityState={{ selected: viewStatus === status }}
              onPress={() => setViewStatus(status)}
              style={[styles.filterChip, viewStatus === status && styles.filterChipSelected]}
            >
              <Text style={[styles.filterText, viewStatus === status && styles.filterTextSelected]}>
                {status === "inbox" ? "Inbox" : "Processed"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator style={styles.loader} />
      ) : (
        <FlatList
          data={captures}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>
              {viewStatus === "inbox" ? "Nothing captured yet." : "No processed captures yet."}
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.captureCard}>
              <View style={styles.captureMeta}>
                <Text style={styles.captureType}>{TYPE_LABELS[item.type]}</Text>
                <Text style={styles.captureDate}>
                  {new Date(item.captured_at).toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.captureContent}>{item.content}</Text>
              <View style={styles.itemActions}>
                {viewStatus === "inbox" ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${item.type} as processed`} hitSlop={8} onPress={() => void changeStatus(item, "processed")}>
                    <Text style={styles.actionText}>Mark processed</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Move capture back to inbox" hitSlop={8} onPress={() => void changeStatus(item, "inbox")}>
                    <Text style={styles.actionText}>Move to inbox</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel="Archive capture" hitSlop={8} onPress={() => void changeStatus(item, "archived")}>
                  <Text style={styles.archiveText}>Archive</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.page, paddingTop: 22, backgroundColor: colors.canvas },
  eyebrow: { color: colors.violet, fontSize: 10, fontWeight: "800", letterSpacing: 2 },
  title: { color: colors.ink, fontSize: 31, fontWeight: "800", marginTop: 8, letterSpacing: -0.6 },
  subtitle: { color: colors.textMuted, fontSize: 14, marginTop: 6 },
  composer: { backgroundColor: colors.white, borderRadius: 22, padding: 17, marginTop: 22, borderWidth: 1, borderColor: colors.border },
  input: { minHeight: 88, maxHeight: 160, color: colors.ink, fontSize: 16, lineHeight: 23, padding: 2 },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
  typeChip: { borderRadius: 20, backgroundColor: colors.surfaceMuted, paddingHorizontal: 11, paddingVertical: 8 },
  typeChipSelected: { backgroundColor: colors.violetSoft },
  typeText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  typeTextSelected: { color: "#7057D6" },
  saveButton: { backgroundColor: colors.violet, borderRadius: 12, alignItems: "center", paddingVertical: 13, marginTop: 14 },
  saveButtonDisabled: { opacity: 0.45 },
  saveButtonText: { color: colors.white, fontSize: 14, fontWeight: "700" },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 26, marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: "700" },
  filterRow: { flexDirection: "row", gap: 6 },
  filterChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.surfaceMuted },
  filterChipSelected: { backgroundColor: colors.violetSoft },
  filterText: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  filterTextSelected: { color: "#7057D6" },
  list: { gap: 10, paddingBottom: 28 },
  captureCard: { backgroundColor: colors.white, borderRadius: 14, padding: 15 },
  captureMeta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  captureType: { color: colors.violet, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  captureDate: { color: colors.textMuted, fontSize: 11 },
  captureContent: { color: "#343957", fontSize: 14, lineHeight: 21, marginTop: 10 },
  itemActions: { flexDirection: "row", gap: 20, marginTop: 14 },
  actionText: { color: colors.violet, fontSize: 12, fontWeight: "700" },
  archiveText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  empty: { color: colors.textMuted, textAlign: "center", paddingVertical: 30, fontSize: 13 },
  error: { color: colors.danger, fontSize: 12, marginTop: 8 },
  loader: { marginTop: 24 }
});
