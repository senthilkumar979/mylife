import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { SQLiteDatabase } from "expo-sqlite";
import { listQuickTasks, setQuickTaskCompleted, type QuickTask } from "../database/repository";
import {
  getDailyReflection,
  getTodayPulse,
  getTodaySummary,
  listTodayPriorities,
  setTodayPriority,
  upsertDailyReflection
} from "../database/todayRepository";
import { colors, radii } from "../design/tokens";
import { SectionHeading } from "./SectionHeading";
import { SurfaceCard } from "./SurfaceCard";

type Props = { db: SQLiteDatabase; onOpenTasks: () => void };

export function TodayFocusSection({ db, onOpenTasks }: Props) {
  const [priorities, setPriorities] = useState<QuickTask[]>([]);
  const [candidates, setCandidates] = useState<QuickTask[]>([]);
  const [summary, setSummary] = useState({ tasksCompleted: 0, prioritiesTotal: 0, prioritiesDone: 0, readingPages: 0, hasReflection: false });
  const [pulse, setPulse] = useState({ overdueTasks: 0, openTodayTasks: 0, readingPagesWeek: 0, nextReminder: null as string | null });
  const [wentWell, setWentWell] = useState("");
  const [improve, setImprove] = useState("");
  const [learned, setLearned] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [priorityRows, taskRows, summaryRow, reflection, pulseRow] = await Promise.all([
      listTodayPriorities(db),
      listQuickTasks(db, "today"),
      getTodaySummary(db),
      getDailyReflection(db),
      getTodayPulse(db)
    ]);
    setPriorities(priorityRows);
    setCandidates(taskRows.filter(task => !priorityRows.some(item => item.id === task.id)).slice(0, 5));
    setSummary(summaryRow);
    setPulse(pulseRow);
    if (reflection) {
      setWentWell(reflection.went_well);
      setImprove(reflection.improve);
      setLearned(reflection.learned);
      setNotes(reflection.notes);
    }
  }, [db]);

  useEffect(() => {
    void refresh().catch(error => setStatus(error instanceof Error ? error.message : "Unable to load Today focus"));
  }, [refresh]);

  return (
    <View style={styles.wrap}>
      <SectionHeading
        title="Today's focus"
        detail={`${summary.prioritiesDone}/${summary.prioritiesTotal || 0} priorities · ${summary.tasksCompleted} tasks done · ${summary.readingPages} pages this week`}
      />
      <SurfaceCard style={styles.pulseCard}>
        <Text style={styles.pulseText}>
          {pulse.openTodayTasks} open today · {pulse.overdueTasks} overdue · {pulse.readingPagesWeek} pages this week
        </Text>
        <Text style={styles.pulseHint}>{pulse.nextReminder ? `Next reminder · ${pulse.nextReminder}` : "No upcoming reminder today"}</Text>
      </SurfaceCard>
      <SurfaceCard style={styles.card}>
        {priorities.length ? priorities.map(task => (
          <Pressable
            key={task.id}
            accessibilityRole="button"
            onPress={async () => {
              await setQuickTaskCompleted(db, task.id, task.is_completed !== 1);
              await refresh();
            }}
            style={styles.row}
          >
            <Text style={styles.check}>{task.is_completed ? "✓" : "○"}</Text>
            <Text style={[styles.task, task.is_completed ? styles.done : null]}>{task.title}</Text>
          </Pressable>
        )) : <Text style={styles.empty}>No priorities yet. Pin a task below.</Text>}
        {candidates.map(task => (
          <Pressable
            key={task.id}
            accessibilityRole="button"
            accessibilityLabel={`Pin ${task.title} as today priority`}
            onPress={async () => {
              await setTodayPriority(db, task.id);
              await refresh();
            }}
            style={styles.pinRow}
          >
            <Text style={styles.pin}>Pin</Text>
            <Text style={styles.candidate}>{task.title}</Text>
          </Pressable>
        ))}
        <Pressable onPress={onOpenTasks} accessibilityRole="button"><Text style={styles.link}>Manage all tasks →</Text></Pressable>
      </SurfaceCard>

      <SectionHeading title="Daily reflection" detail={summary.hasReflection ? "Saved for today" : "Capture a short note"} />
      <SurfaceCard style={styles.card}>
        <TextInput value={wentWell} onChangeText={setWentWell} placeholder="What went well?" placeholderTextColor={colors.textMuted} style={styles.input} />
        <TextInput value={improve} onChangeText={setImprove} placeholder="What could improve?" placeholderTextColor={colors.textMuted} style={styles.input} />
        <TextInput value={learned} onChangeText={setLearned} placeholder="What did I learn?" placeholderTextColor={colors.textMuted} style={styles.input} />
        <TextInput value={notes} onChangeText={setNotes} placeholder="Notes" placeholderTextColor={colors.textMuted} style={[styles.input, styles.notes]} multiline />
        <Pressable
          accessibilityRole="button"
          style={styles.save}
          onPress={async () => {
            await upsertDailyReflection(db, { wentWell, improve, learned, notes });
            setStatus("Reflection saved");
            await refresh();
          }}
        >
          <Text style={styles.saveText}>Save reflection</Text>
        </Pressable>
        {status ? <Text style={styles.status}>{status}</Text> : null}
      </SurfaceCard>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, marginBottom: 20 },
  pulseCard: { padding: 12, gap: 4 },
  pulseText: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  pulseHint: { color: colors.textMuted, fontSize: 11 },
  card: { padding: 14, gap: 10 },
  row: { flexDirection: "row", gap: 10, alignItems: "center", minHeight: 40 },
  check: { color: colors.emerald, fontSize: 16, fontWeight: "800", width: 18 },
  task: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: "600" },
  done: { color: colors.textMuted, textDecorationLine: "line-through" },
  empty: { color: colors.textMuted, fontSize: 12 },
  pinRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  pin: { color: colors.violet, fontSize: 11, fontWeight: "800" },
  candidate: { color: colors.inkSoft, fontSize: 12, flex: 1 },
  link: { color: colors.violet, fontSize: 11, fontWeight: "800", marginTop: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 12, minHeight: 42, color: colors.ink, backgroundColor: colors.white },
  notes: { minHeight: 64, textAlignVertical: "top", paddingTop: 10 },
  save: { backgroundColor: colors.violet, borderRadius: radii.control, minHeight: 44, alignItems: "center", justifyContent: "center" },
  saveText: { color: colors.white, fontWeight: "800", fontSize: 13 },
  status: { color: colors.emerald, fontSize: 11 }
});
