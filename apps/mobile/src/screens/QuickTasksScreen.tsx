import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { createQuickTask, deleteQuickTask, listQuickTasks, setQuickTaskCompleted, type QuickTask, type QuickTaskPriority } from "../database/repository";
import { setTodayPriority } from "../database/todayRepository";
import { useTheme } from "../design/theme";
import { useHaptics } from "../design/useHaptics";
import type { ThemeColors } from "../design/tokens";
import { radii as radiiTokens, spacing as spacingTokens } from "../design/tokens";

type TaskView = "today" | "upcoming" | "all";

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function QuickTasksScreen() {
  const db = useSQLiteContext();
  const { colors, radii, spacing } = useTheme();
  const haptics = useHaptics();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const [view, setView] = useState<TaskView>("today");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<QuickTaskPriority>("normal");
  const [tasks, setTasks] = useState<QuickTask[]>([]);
  const [completed, setCompleted] = useState<QuickTask[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [active, all] = await Promise.all([listQuickTasks(db, view), listQuickTasks(db, "all")]);
      setTasks(active);
      setCompleted(all.filter(item => item.is_completed === 1).slice(0, 20));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load tasks.");
    } finally {
      setLoading(false);
    }
  }, [db, view]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addTask = async () => {
    if (!title.trim()) {
      setError("Enter a task title.");
      return;
    }
    try {
      setSaving(true);
      await createQuickTask(db, {
        title,
        description: description.trim() || null,
        dueDate: dueDate.trim() || null,
        priority
      });
      haptics.success();
      setTitle("");
      setDescription("");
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
      haptics.success();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update task.");
    }
  };

  const confirmDelete = (item: QuickTask) => {
    haptics.warning();
    Alert.alert("Delete task?", `“${item.title}” will be permanently deleted.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void deleteQuickTask(db, item.id)
            .then(refresh)
            .catch(cause => setError(cause instanceof Error ? cause.message : "Unable to delete task."));
        }
      }
    ]);
  };

  const renderTask = (item: QuickTask) => (
    <View key={item.id} style={styles.taskRow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.is_completed === 1 }}
        onPress={() => void toggleTask(item)}
        style={[styles.check, item.is_completed === 1 && styles.checkDone]}
      >
        <Text style={styles.checkText}>{item.is_completed === 1 ? "✓" : ""}</Text>
      </Pressable>
      <View style={styles.taskCopy}>
        <Text style={[styles.taskTitle, item.is_completed === 1 && styles.taskDone]}>{item.title}</Text>
        {item.description ? <Text style={styles.taskMeta}>{item.description}</Text> : null}
        <Text style={styles.taskMeta}>
          {item.due_date
            ? item.due_date < localDateKey() && item.is_completed !== 1
              ? `Overdue · ${item.due_date}`
              : `Due ${item.due_date}`
            : "No due date"}{" "}
          · {item.priority.toUpperCase()}
        </Text>
      </View>
      {item.is_completed !== 1 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pin ${item.title} for today`}
          onPress={() => {
            void setTodayPriority(db, item.id).then(() => {
              haptics.light();
              return refresh();
            });
          }}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={styles.pin}>Pin</Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`} onPress={() => confirmDelete(item)} style={{ minHeight: 44, justifyContent: "center" }}>
        <Text style={styles.delete}>×</Text>
      </Pressable>
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>MYLIFE · FOCUS</Text>
        <Text style={styles.title}>Quick Tasks</Text>
        <Text style={styles.subtitle}>A short list of what needs your attention.</Text>
        <View style={styles.addCard}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="What needs doing?"
            placeholderTextColor={colors.textMuted}
            style={styles.titleInput}
            maxLength={160}
            returnKeyType="done"
            onSubmitEditing={() => void addTask()}
            accessibilityLabel="Task title"
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Notes (optional)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={2000}
            accessibilityLabel="Task description"
          />
          <Text style={styles.fieldLabel}>DUE DATE · OPTIONAL · YYYY-MM-DD</Text>
          <TextInput
            value={dueDate}
            onChangeText={setDueDate}
            placeholder={localDateKey()}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            autoCapitalize="none"
            accessibilityLabel="Task due date"
          />
          <Text style={styles.fieldLabel}>PRIORITY</Text>
          <View style={styles.priorityRow}>
            {(["low", "normal", "high"] as const).map(item => (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: priority === item }}
                onPress={() => setPriority(item)}
                style={[styles.priorityChip, priority === item && styles.prioritySelected]}
              >
                <Text style={[styles.priorityText, priority === item && styles.priorityTextSelected]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void addTask()} style={[styles.addButton, saving && styles.disabled]}>
            <Text style={styles.addButtonText}>{saving ? "Adding…" : "Add task  +"}</Text>
          </Pressable>
        </View>
        <View style={styles.viewTabs} accessibilityRole="tablist">
          {(["today", "upcoming", "all"] as const).map(item => (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === item }}
              onPress={() => setView(item)}
              style={[styles.viewTab, view === item && styles.viewTabSelected]}
            >
              <Text style={[styles.viewTabText, view === item && styles.viewTabTextSelected]}>
                {item === "today" ? "Today" : item === "upcoming" ? "Upcoming" : "All open"}
              </Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search tasks"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          accessibilityLabel="Search tasks"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {loading ? <ActivityIndicator color={colors.violet} style={styles.loader} /> : null}
        <View style={styles.listCard}>
          <Text style={styles.sectionTitle}>{view === "today" ? "Today & overdue" : view === "upcoming" ? "Coming up" : "Open tasks"}</Text>
          {(() => {
            const query = search.trim().toLocaleLowerCase();
            const filtered = query
              ? tasks.filter(
                  item =>
                    item.title.toLocaleLowerCase().includes(query) ||
                    (item.description ?? "").toLocaleLowerCase().includes(query)
                )
              : tasks;
            if (!loading && filtered.length === 0) {
              return (
                <Text style={styles.empty}>
                  {query ? "No tasks match this search." : "Nothing here. Add a task when something needs your attention."}
                </Text>
              );
            }
            return filtered.map(renderTask);
          })()}
        </View>
        {completed.length > 0 ? (
          <View style={styles.listCard}>
            <Text style={styles.sectionTitle}>Recently completed</Text>
            {completed
              .filter(item => {
                const query = search.trim().toLocaleLowerCase();
                return (
                  !query ||
                  item.title.toLocaleLowerCase().includes(query) ||
                  (item.description ?? "").toLocaleLowerCase().includes(query)
                );
              })
              .map(renderTask)}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function createStyles(
  colors: ThemeColors,
  radii: typeof radiiTokens,
  spacing: typeof spacingTokens
) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas },
    content: { paddingHorizontal: spacing.page, paddingTop: 18, paddingBottom: 36, gap: 13 },
    eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
    title: { color: colors.ink, fontSize: 32, fontWeight: "800", marginTop: 5, letterSpacing: -0.7 },
    subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginBottom: 5 },
    addCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.card,
      padding: 17,
      gap: 11,
      borderWidth: 1,
      borderColor: colors.border
    },
    titleInput: { color: colors.text, fontSize: 18, fontWeight: "700", paddingVertical: 9, minHeight: 48 },
    fieldLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 0.9, marginTop: 5 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.control,
      paddingHorizontal: 13,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 14,
      backgroundColor: colors.canvas,
      minHeight: 48
    },
    priorityRow: { flexDirection: "row", gap: 7 },
    priorityChip: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: radii.pill,
      backgroundColor: colors.surfaceMuted,
      minHeight: 44,
      justifyContent: "center"
    },
    prioritySelected: { backgroundColor: colors.violetSoft },
    priorityText: { color: colors.textMuted, fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
    priorityTextSelected: { color: colors.violet },
    addButton: {
      backgroundColor: colors.violet,
      borderRadius: radii.control,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 13,
      marginTop: 4,
      minHeight: 50
    },
    addButtonText: { color: colors.white, fontSize: 12, fontWeight: "800" },
    disabled: { opacity: 0.5 },
    viewTabs: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: radii.control, padding: 4 },
    viewTab: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 9, minHeight: 44, justifyContent: "center" },
    viewTabSelected: { backgroundColor: colors.surface },
    viewTabText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
    viewTabTextSelected: { color: colors.ink },
    listCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.card - 4,
      padding: 16,
      gap: 11,
      borderWidth: 1,
      borderColor: colors.border
    },
    sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: "800" },
    taskRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
      paddingVertical: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      minHeight: 48
    },
    check: {
      width: 30,
      height: 30,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center"
    },
    checkDone: { backgroundColor: colors.emerald, borderColor: colors.emerald },
    checkText: { color: colors.white, fontSize: 14, fontWeight: "800" },
    taskCopy: { flex: 1, gap: 3 },
    taskTitle: { color: colors.ink, fontSize: 14, fontWeight: "700" },
    taskDone: { color: colors.textMuted, textDecorationLine: "line-through" },
    taskMeta: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
    pin: { color: colors.violet, fontSize: 11, fontWeight: "800", paddingHorizontal: 6 },
    delete: { color: colors.danger, fontSize: 22, paddingHorizontal: 4 },
    empty: { color: colors.textMuted, fontSize: 11, lineHeight: 16, paddingVertical: 10 },
    error: { color: colors.danger, fontSize: 11 },
    loader: { marginVertical: 10 }
  });
}
