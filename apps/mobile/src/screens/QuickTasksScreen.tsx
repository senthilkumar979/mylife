import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { createQuickTask, deleteQuickTask, listQuickTasks, setQuickTaskCompleted, type QuickTask, type QuickTaskPriority } from "../database/repository";
import { BottomTabBar } from "../components/BottomTabBar";
import { colors, spacing } from "../design/tokens";

type TaskView = "today" | "upcoming" | "all";

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function QuickTasksScreen() {
  const db = useSQLiteContext();
  const [view, setView] = useState<TaskView>("today");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<QuickTaskPriority>("normal");
  const [tasks, setTasks] = useState<QuickTask[]>([]);
  const [completed, setCompleted] = useState<QuickTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [activeRows, allRows] = await Promise.all([
        listQuickTasks(db, view),
        listQuickTasks(db, "all")
      ]);
      setTasks(activeRows);
      setCompleted(allRows.filter(item => item.is_completed === 1).slice(0, 20));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load tasks.");
    } finally {
      setLoading(false);
    }
  }, [db, view]);

  useEffect(() => { void refresh(); }, [refresh]);

  const addTask = async () => {
    if (!title.trim()) { setError("Enter a task title."); return; }
    try {
      setSaving(true);
      await createQuickTask(db, { title, dueDate: dueDate.trim() || null, priority });
      setTitle("");
      setDueDate("");
      setPriority("normal");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add task.");
    } finally {
      setSaving(false);
    }
  };

  const toggleTask = async (item: QuickTask) => {
    try {
      await setQuickTaskCompleted(db, item.id, item.is_completed !== 1);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update task.");
    }
  };

  const confirmDelete = (item: QuickTask) => {
    Alert.alert("Delete task?", `“${item.title}” will be permanently deleted.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => {
        void deleteQuickTask(db, item.id).then(refresh).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to delete task."));
      } }
    ]);
  };

  const renderTask = (item: QuickTask, isDone = false) => (
    <View key={item.id} style={styles.taskRow}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.is_completed === 1 }} onPress={() => void toggleTask(item)} style={[styles.check, item.is_completed === 1 && styles.checkDone]}>
        <Text style={styles.checkText}>{item.is_completed === 1 ? "✓" : ""}</Text>
      </Pressable>
      <View style={styles.taskCopy}>
        <Text style={[styles.taskTitle, item.is_completed === 1 && styles.taskDone]}>{item.title}</Text>
        <Text style={styles.taskMeta}>{item.due_date ? (item.due_date < localDateKey() && !isDone ? `Overdue · ${item.due_date}` : `Due ${item.due_date}`) : "No due date"} · {item.priority.toUpperCase()}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`} onPress={() => confirmDelete(item)}><Text style={styles.delete}>×</Text></Pressable>
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>MYLIFE · FOCUS</Text>
        <Text style={styles.title}>Quick Tasks</Text>
        <Text style={styles.subtitle}>A short list of what needs your attention.</Text>

        <View style={styles.addCard}>
          <TextInput value={title} onChangeText={setTitle} placeholder="What needs doing?" placeholderTextColor={colors.textMuted} style={styles.titleInput} maxLength={160} returnKeyType="done" onSubmitEditing={() => void addTask()} accessibilityLabel="Task title" />
          <Text style={styles.fieldLabel}>DUE DATE · OPTIONAL · YYYY-MM-DD</Text>
          <TextInput value={dueDate} onChangeText={setDueDate} placeholder={localDateKey()} placeholderTextColor={colors.textMuted} style={styles.input} autoCapitalize="none" accessibilityLabel="Task due date" />
          <Text style={styles.fieldLabel}>PRIORITY</Text>
          <View style={styles.priorityRow}>
            {(["low", "normal", "high"] as const).map(item => (
              <Pressable key={item} onPress={() => setPriority(item)} style={[styles.priorityChip, priority === item && styles.prioritySelected]}>
                <Text style={[styles.priorityText, priority === item && styles.priorityTextSelected]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void addTask()} style={[styles.addButton, saving && styles.disabled]}>
            <Text style={styles.addButtonText}>{saving ? "Adding…" : "Add task  +"}</Text>
          </Pressable>
        </View>

        <View style={styles.viewTabs}>
          {(["today", "upcoming", "all"] as const).map(item => (
            <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: view === item }} onPress={() => setView(item)} style={[styles.viewTab, view === item && styles.viewTabSelected]}>
              <Text style={[styles.viewTabText, view === item && styles.viewTabTextSelected]}>{item === "today" ? "Today" : item === "upcoming" ? "Upcoming" : "All open"}</Text>
            </Pressable>
          ))}
        </View>

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator color={colors.violet} style={styles.loader} /> : null}
        <View style={styles.listCard}>
          <Text style={styles.sectionTitle}>{view === "today" ? "Today & overdue" : view === "upcoming" ? "Coming up" : "Open tasks"}</Text>
          {!loading && tasks.length === 0 ? <Text style={styles.empty}>Nothing here. Keep it that way, or add a task above.</Text> : tasks.map(item => renderTask(item))}
        </View>
        {completed.length > 0 ? (
          <View style={styles.listCard}>
            <Text style={styles.sectionTitle}>Recently completed</Text>
            {completed.map(item => renderTask(item, true))}
          </View>
        ) : null}
      </ScrollView>
      <BottomTabBar selected="tasks" onSelect={tab => { if (tab !== "tasks") { /* parent tab navigation is handled by the app shell */ } }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 22, paddingBottom: 26, gap: 12 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginTop: 4 },
  subtitle: { color: colors.textMuted, fontSize: 12, marginBottom: 4 },
  addCard: { backgroundColor: colors.white, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  titleInput: { color: colors.ink, fontSize: 17, fontWeight: "700", paddingVertical: 8 },
  fieldLabel: { color: colors.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 0.8, marginTop: 3 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 10, color: colors.ink, fontSize: 12, backgroundColor: colors.white },
  priorityRow: { flexDirection: "row", gap: 7 },
  priorityChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.surfaceMuted },
  prioritySelected: { backgroundColor: colors.violetSoft },
  priorityText: { color: colors.textMuted, fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
  priorityTextSelected: { color: colors.violet },
  addButton: { backgroundColor: colors.ink, borderRadius: 11, alignItems: "center", paddingVertical: 12, marginTop: 3 },
  addButtonText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.5 },
  viewTabs: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 4 },
  viewTab: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
  viewTabSelected: { backgroundColor: colors.white },
  viewTabText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  viewTabTextSelected: { color: colors.ink },
  listCard: { backgroundColor: colors.white, borderRadius: 15, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  taskRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  check: { width: 23, height: 23, borderRadius: 8, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  checkDone: { backgroundColor: colors.emerald, borderColor: colors.emerald },
  checkText: { color: colors.white, fontSize: 14, fontWeight: "800" },
  taskCopy: { flex: 1, gap: 3 },
  taskTitle: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  taskDone: { color: colors.textMuted, textDecorationLine: "line-through" },
  taskMeta: { color: colors.textMuted, fontSize: 9 },
  delete: { color: colors.danger, fontSize: 22, paddingHorizontal: 4 },
  empty: { color: colors.textMuted, fontSize: 11, lineHeight: 16, paddingVertical: 10 },
  error: { color: colors.danger, fontSize: 11 },
  loader: { marginVertical: 10 }
});
