import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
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
import { useTheme } from "../design/theme";
import { useHaptics } from "../design/useHaptics";
import type { ThemeColors } from "../design/tokens";
import { AppText } from "./AppText";
import { PrimaryButton } from "./PrimaryButton";
import { SectionHeading } from "./SectionHeading";
import { SurfaceCard } from "./SurfaceCard";

type Props = { db: SQLiteDatabase; onOpenTasks: () => void };

export function TodayFocusSection({ db, onOpenTasks }: Props) {
  const { colors, radii } = useTheme();
  const haptics = useHaptics();
  const styles = useMemo(() => createStyles(colors, radii.control), [colors, radii.control]);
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
        <AppText variant="callout" weight="700">
          {pulse.openTodayTasks} open today · {pulse.overdueTasks} overdue · {pulse.readingPagesWeek} pages this week
        </AppText>
        <AppText variant="caption" tone="muted">
          {pulse.nextReminder ? `Next reminder · ${pulse.nextReminder}` : "No upcoming reminder today"}
        </AppText>
      </SurfaceCard>
      <SurfaceCard style={styles.card}>
        {priorities.length ? (
          priorities.map(task => (
            <Pressable
              key={task.id}
              accessibilityRole="button"
              accessibilityLabel={`${task.is_completed ? "Mark incomplete" : "Mark complete"}: ${task.title}`}
              onPress={async () => {
                await setQuickTaskCompleted(db, task.id, task.is_completed !== 1);
                haptics.success();
                await refresh();
              }}
              style={styles.row}
            >
              <AppText variant="callout" tone="emerald" weight="800" style={{ width: 18 }}>
                {task.is_completed ? "✓" : "○"}
              </AppText>
              <AppText variant="callout" tone={task.is_completed ? "muted" : "default"} style={task.is_completed ? styles.done : { flex: 1 }}>
                {task.title}
              </AppText>
            </Pressable>
          ))
        ) : (
          <AppText variant="callout" tone="muted">
            No priorities yet. Pin a task below.
          </AppText>
        )}
        {candidates.map(task => (
          <Pressable
            key={task.id}
            accessibilityRole="button"
            accessibilityLabel={`Pin ${task.title} as today priority`}
            onPress={async () => {
              await setTodayPriority(db, task.id);
              haptics.light();
              await refresh();
            }}
            style={styles.pinRow}
          >
            <AppText variant="caption" tone="violet" weight="800">
              Pin
            </AppText>
            <AppText variant="callout" tone="muted" style={{ flex: 1 }}>
              {task.title}
            </AppText>
          </Pressable>
        ))}
        <Pressable onPress={onOpenTasks} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
          <AppText variant="caption" tone="violet" weight="800">
            Manage all tasks →
          </AppText>
        </Pressable>
      </SurfaceCard>

      <SectionHeading title="Daily reflection" detail={summary.hasReflection ? "Saved for today" : "Capture a short note"} />
      <SurfaceCard style={styles.card}>
        <TextInput
          accessibilityLabel="What went well"
          value={wentWell}
          onChangeText={setWentWell}
          placeholder="What went well?"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <TextInput
          accessibilityLabel="What could improve"
          value={improve}
          onChangeText={setImprove}
          placeholder="What could improve?"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <TextInput
          accessibilityLabel="What did I learn"
          value={learned}
          onChangeText={setLearned}
          placeholder="What did I learn?"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <TextInput
          accessibilityLabel="Reflection notes"
          value={notes}
          onChangeText={setNotes}
          placeholder="Notes"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, styles.notes]}
          multiline
        />
        <PrimaryButton
          label="Save reflection"
          onPress={async () => {
            await upsertDailyReflection(db, { wentWell, improve, learned, notes });
            haptics.success();
            setStatus("Reflection saved");
            await refresh();
          }}
        />
        {status ? (
          <AppText variant="caption" tone="emerald">
            {status}
          </AppText>
        ) : null}
      </SurfaceCard>
    </View>
  );
}

function createStyles(colors: ThemeColors, controlRadius: number) {
  return StyleSheet.create({
    wrap: { gap: 12, marginBottom: 20 },
    pulseCard: { padding: 12, gap: 4 },
    card: { padding: 14, gap: 10 },
    row: { flexDirection: "row", gap: 10, alignItems: "center", minHeight: 44 },
    done: { flex: 1, textDecorationLine: "line-through" },
    pinRow: { flexDirection: "row", gap: 8, alignItems: "center", minHeight: 44 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: controlRadius,
      paddingHorizontal: 12,
      minHeight: 48,
      color: colors.text,
      backgroundColor: colors.surface,
      fontSize: 15
    },
    notes: { minHeight: 72, textAlignVertical: "top", paddingTop: 12 }
  });
}
