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
import {
  createQuickCapture,
  listQuickCaptures,
  updateQuickCaptureStatus,
  type QuickCapture,
  type QuickCaptureStatus,
  type QuickCaptureType
} from "../database/repository";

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

      <View style={styles.composer}>
        <TextInput
          accessibilityLabel="Capture content"
          multiline
          maxLength={5000}
          placeholder="What's on your mind?"
          placeholderTextColor="#96928C"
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
      </View>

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
                  <Pressable onPress={() => void changeStatus(item, "processed")}>
                    <Text style={styles.actionText}>Mark processed</Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => void changeStatus(item, "inbox")}>
                    <Text style={styles.actionText}>Move to inbox</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => void changeStatus(item, "archived")}>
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
  container: { flex: 1, paddingHorizontal: 22, paddingTop: 24, backgroundColor: "#F7F7F5" },
  eyebrow: { color: "#A04E73", fontSize: 11, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: "#20201F", fontSize: 30, fontWeight: "700", marginTop: 8 },
  subtitle: { color: "#706D67", fontSize: 14, marginTop: 6 },
  composer: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginTop: 22 },
  input: { minHeight: 88, maxHeight: 160, color: "#292825", fontSize: 16, lineHeight: 23, padding: 2 },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
  typeChip: { borderRadius: 20, backgroundColor: "#F2F0ED", paddingHorizontal: 11, paddingVertical: 8 },
  typeChipSelected: { backgroundColor: "#F5E5EC" },
  typeText: { color: "#6F6B65", fontSize: 12, fontWeight: "600" },
  typeTextSelected: { color: "#963D66" },
  saveButton: { backgroundColor: "#A04E73", borderRadius: 12, alignItems: "center", paddingVertical: 13, marginTop: 14 },
  saveButtonDisabled: { opacity: 0.45 },
  saveButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 26, marginBottom: 12 },
  sectionTitle: { color: "#292825", fontSize: 19, fontWeight: "700" },
  filterRow: { flexDirection: "row", gap: 6 },
  filterChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, backgroundColor: "#ECEAE6" },
  filterChipSelected: { backgroundColor: "#EAD2DD" },
  filterText: { color: "#716D67", fontSize: 11, fontWeight: "600" },
  filterTextSelected: { color: "#873455" },
  list: { gap: 10, paddingBottom: 28 },
  captureCard: { backgroundColor: "#FFFFFF", borderRadius: 14, padding: 15 },
  captureMeta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  captureType: { color: "#A04E73", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  captureDate: { color: "#96928C", fontSize: 11 },
  captureContent: { color: "#302E2A", fontSize: 14, lineHeight: 21, marginTop: 10 },
  itemActions: { flexDirection: "row", gap: 20, marginTop: 14 },
  actionText: { color: "#A04E73", fontSize: 12, fontWeight: "700" },
  archiveText: { color: "#858078", fontSize: 12, fontWeight: "600" },
  empty: { color: "#858078", textAlign: "center", paddingVertical: 30, fontSize: 13 },
  error: { color: "#B42318", fontSize: 12, marginTop: 8 },
  loader: { marginTop: 24 }
});
