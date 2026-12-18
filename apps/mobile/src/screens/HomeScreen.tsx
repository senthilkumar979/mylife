import { useCallback, useEffect, useMemo, useState } from "react";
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
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { spacing } from "../design/tokens";
import {
  createQuickCapture,
  listQuickCaptures,
  updateQuickCaptureStatus,
  type QuickCapture,
  type QuickCaptureStatus,
  type QuickCaptureType
} from "../database/repository";
import { convertCaptureAsKind, convertCaptureToTask } from "../database/todayRepository";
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
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const db = useSQLiteContext();
  const [captures, setCaptures] = useState<QuickCapture[]>([]);
  const [content, setContent] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<QuickCaptureType | "all">("all");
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
  const visibleCaptures = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return captures.filter(item =>
      (typeFilter === "all" || item.type === typeFilter) &&
      (!query || item.content.toLocaleLowerCase().includes(query))
    );
  }, [captures, search, typeFilter]);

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

      <TextInput
        accessibilityLabel={`Search ${statusLabel.toLowerCase()} captures`}
        accessibilityHint="Filters captures by their text."
        value={search}
        onChangeText={setSearch}
        placeholder="Search captures"
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={styles.searchInput}
      />
      <View style={styles.typeFilterRow}>
        {([{ value: "all", label: "All" }, ...CAPTURE_TYPES] as const).map(type => {
          const selected = typeFilter === type.value;
          return (
            <Pressable key={type.value} accessibilityRole="button"
              accessibilityState={{ selected }} accessibilityLabel={`Filter by ${type.label}`}
              onPress={() => setTypeFilter(type.value)}
              style={[styles.typeFilterChip, selected && styles.typeChipSelected]}>
              <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{type.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator style={styles.loader} />
      ) : (
        <FlatList
          data={visibleCaptures}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>
              {search.trim() || typeFilter !== "all" ? "No captures match these filters." : viewStatus === "inbox" ? "Nothing captured yet." : "No processed captures yet."}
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
                  <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${item.type} as processed`} hitSlop={8} style={styles.actionButton} onPress={() => void changeStatus(item, "processed")}>
                    <Text style={styles.actionText}>Mark processed</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Move capture back to inbox" hitSlop={8} style={styles.actionButton} onPress={() => void changeStatus(item, "inbox")}>
                    <Text style={styles.actionText}>Move to inbox</Text>
                  </Pressable>
                )}
                {!item.converted_task_id && !item.converted_kind ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Convert capture to task"
                      hitSlop={8}
                      style={styles.actionButton}
                      onPress={() => {
                        void convertCaptureToTask(db, item.id)
                          .then(() => refresh())
                          .catch(cause => setError(cause instanceof Error ? cause.message : "Unable to convert capture."));
                      }}
                    >
                      <Text style={styles.actionText}>To task</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Keep capture as note"
                      hitSlop={8}
                      style={styles.actionButton}
                      onPress={() => {
                        void convertCaptureAsKind(db, item.id, "note")
                          .then(refresh)
                          .catch(cause => setError(cause instanceof Error ? cause.message : "Unable to convert capture."));
                      }}
                    >
                      <Text style={styles.actionText}>As note</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mark capture as reading idea"
                      hitSlop={8}
                      style={styles.actionButton}
                      onPress={() => {
                        void convertCaptureAsKind(db, item.id, "readingIdea")
                          .then(refresh)
                          .catch(cause => setError(cause instanceof Error ? cause.message : "Unable to convert capture."));
                      }}
                    >
                      <Text style={styles.actionText}>Reading idea</Text>
                    </Pressable>
                  </>
                ) : (
                  <Text style={styles.archiveText}>{item.converted_task_id ? "Linked task" : `Saved as ${item.converted_kind}`}</Text>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel="Archive capture" hitSlop={8} style={styles.actionButton} onPress={() => void changeStatus(item, "archived")}>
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

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.page, paddingTop: 18, backgroundColor: colors.canvas },
  eyebrow: { color: colors.violet, fontSize: 10, fontWeight: "800", letterSpacing: 2 },
  title: { color: colors.ink, fontSize: 32, fontWeight: "800", marginTop: 7, letterSpacing: -0.8 },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 5 },
  composer: { backgroundColor: colors.surface, borderRadius: radii.card, padding: 17, marginTop: 18, borderWidth: 1, borderColor: colors.border },
  input: { minHeight: 104, maxHeight: 180, color: colors.ink, fontSize: 16, lineHeight: 24, padding: 2 },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  typeChip: { minHeight: 40, justifyContent: "center", borderRadius: radii.pill, backgroundColor: colors.surfaceMuted, paddingHorizontal: 13, paddingVertical: 8 },
  typeChipSelected: { backgroundColor: colors.violetSoft },
  typeText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  typeTextSelected: { color: colors.violet },
  saveButton: { minHeight: 48, backgroundColor: colors.violet, borderRadius: radii.control, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 12, marginTop: 15 },
  saveButtonDisabled: { opacity: 0.45 },
  saveButtonText: { color: colors.white, fontSize: 14, fontWeight: "700" },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 23, marginBottom: 12, gap: 10 },
  searchInput: { minHeight: 48, borderRadius: radii.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 15, color: colors.ink, fontSize: 14, marginBottom: 11 },
  typeFilterRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 8 },
  typeFilterChip: { minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.surfaceMuted },
  sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: "700" },
  filterRow: { flexDirection: "row", gap: 6 },
  filterChip: { minHeight: 38, justifyContent: "center", paddingHorizontal: 12, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
  filterChipSelected: { backgroundColor: colors.violetSoft },
  filterText: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  filterTextSelected: { color: colors.violet },
  list: { gap: 11, paddingTop: 5, paddingBottom: 32, flexGrow: 1 },
  captureCard: { backgroundColor: colors.surface, borderRadius: radii.card - 4, padding: 16, borderWidth: 1, borderColor: colors.border },
  captureMeta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  captureType: { color: colors.violet, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  captureDate: { color: colors.textMuted, fontSize: 11 },
  captureContent: { color: colors.inkSoft, fontSize: 15, lineHeight: 23, marginTop: 11 },
  itemActions: { flexDirection: "row", gap: 8, marginTop: 14, paddingTop: 9, borderTopWidth: 1, borderTopColor: colors.border, flexWrap: "wrap" },
  actionButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, borderRadius: radii.pill, backgroundColor: colors.violetSoft },
  actionText: { color: colors.violet, fontSize: 12, fontWeight: "700" },
  archiveText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  empty: { color: colors.textMuted, textAlign: "center", paddingVertical: 30, fontSize: 13 },
  error: { color: colors.danger, fontSize: 12, marginTop: 8 },
  loader: { marginTop: 24 }
});
}

