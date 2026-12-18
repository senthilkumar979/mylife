import { useCallback, useEffect, useState, useMemo } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { areRoutineNotificationsEnabled, disableRoutineNotifications, enableRoutineNotifications, getQuietHours, saveQuietHours, syncRoutineNotifications, type QuietHours } from "../notifications/routineNotifications";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";
import {
  addRoutineSchedule,
  createRoutine,
  deleteRoutineSchedule,
  getRoutineDailyProgress,
  getRoutineStreakStats,
  listRoutineSchedules,
  listRoutines,
  recordRoutineCompletion,
  undoLatestRoutineCompletion,
  setRoutineActive,
  updateRoutine,
  updateRoutineSchedule,
  type Routine,
  type RoutineSchedule
} from "../database/repository";
import { syncTodayWidget } from "../widgets/syncTodayWidget";
import {
  getRoutineAdherence,
  listRoutineCompletionDates,
  listRoutineDayMarks,
  markRoutineDay
} from "../database/todayRepository";
import { RoutineHistoryStrip } from "../components/RoutineHistoryStrip";

const DAYS = [
  { label: "S", value: 0 }, { label: "M", value: 1 }, { label: "T", value: 2 },
  { label: "W", value: 3 }, { label: "T", value: 4 }, { label: "F", value: 5 },
  { label: "S", value: 6 }
];

const ROUTINE_TEMPLATES = [
  { name: "Morning stretch", category: "Health", target: "1" },
  { name: "Deep work block", category: "Focus", target: "1" },
  { name: "Evening wind-down", category: "Wellbeing", target: "1" }
] as const;

function localDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function RoutineScreen() {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const db = useSQLiteContext();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [schedules, setSchedules] = useState<Record<string, RoutineSchedule[]>>({});
  const [progress, setProgress] = useState<Record<string, { completed: number; target: number }>>({});
  const [streaks, setStreaks] = useState<Record<string, { currentStreak: number; bestStreak: number; lastCompletedDate: string | null }>>({});
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [target, setTarget] = useState("1");
  const [marks, setMarks] = useState<Record<string, { local_date: string; mark: "rest" | "skipped" }[]>>({});
  const [histories, setHistories] = useState<Record<string, string[]>>({});
  const [adherence, setAdherence] = useState<Record<string, { completedDays: number; restDays: number; skippedDays: number; windowDays: number }>>({});
  const [time, setTime] = useState("08:00");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<string>("Not enabled");
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [quietHours, setQuietHours] = useState<QuietHours>({ enabled: false, start: "22:00", end: "07:00" });
  const [quietHoursSaving, setQuietHoursSaving] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      await syncRoutineNotifications(db);
      const remindersEnabled = await areRoutineNotificationsEnabled(db);
      setNotificationsEnabled(remindersEnabled);
      setNotificationStatus(remindersEnabled ? "Enabled" : "Not enabled");
      setQuietHours(await getQuietHours(db));
      const rows = await listRoutines(db, showInactive);
      setRoutines(rows);
      const scheduleEntries = await Promise.all(rows.map(async routine => [
        routine.id, await listRoutineSchedules(db, routine.id)
      ] as const));
      setSchedules(Object.fromEntries(scheduleEntries));
      const today = localDateKey();
      const progressEntries = await Promise.all(rows.map(async routine => {
        const result = await getRoutineDailyProgress(db, routine.id, today);
        return [routine.id, { completed: result.completed, target: result.target }] as const;
      }));
      setProgress(Object.fromEntries(progressEntries));
      const streakEntries = await Promise.all(rows.map(async routine => [
        routine.id, await getRoutineStreakStats(db, routine.id, today)
      ] as const));
      setStreaks(Object.fromEntries(streakEntries));
      const markEntries = await Promise.all(rows.map(async routine => [
        routine.id, await listRoutineDayMarks(db, routine.id, 14)
      ] as const));
      setMarks(Object.fromEntries(markEntries));
      const historyEntries = await Promise.all(rows.map(async routine => [
        routine.id, await listRoutineCompletionDates(db, routine.id, 14)
      ] as const));
      setHistories(Object.fromEntries(historyEntries));
      const adherenceEntries = await Promise.all(rows.map(async routine => [
        routine.id, await getRoutineAdherence(db, routine.id, 14)
      ] as const));
      setAdherence(Object.fromEntries(adherenceEntries));
      await syncTodayWidget(db);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load routines.");
    } finally {
      setLoading(false);
    }
  }, [db, showInactive]);

  useEffect(() => { void refresh(); }, [refresh]);

  const enableNotifications = async () => {
    try {
      setNotificationStatus("Requesting permission…");
      const enabled = await enableRoutineNotifications(db);
      setNotificationsEnabled(enabled);
      setNotificationStatus(enabled ? "Enabled" : "Permission denied in iOS Settings");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to enable reminders.");
      setNotificationStatus("Not enabled");
    }
  };

  const disableNotifications = async () => {
    try {
      await disableRoutineNotifications(db);
      setNotificationsEnabled(false);
      setNotificationStatus("Disabled");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to disable reminders.");
    }
  };

  const saveQuietHoursSettings = async () => {
    try {
      setQuietHoursSaving(true);
      await saveQuietHours(db, quietHours);
      await syncRoutineNotifications(db);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save quiet hours.");
    } finally {
      setQuietHoursSaving(false);
    }
  };

  const resetForm = () => {
    setName("");
    setCategory("");
    setDescription("");
    setStartDate("");
    setEndDate("");
    setTarget("1");
    setTime("08:00");
    setWeekdays([1, 2, 3, 4, 5, 6, 0]);
    setEditingId(null);
    setEditingScheduleId(null);
  };

  const save = async () => {
    if (saving) return;
    try {
      setSaving(true);
      const dailyTarget = Number(target);
      if (!Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > 100) {
        throw new Error("Daily target must be between 1 and 100.");
      }
      if (editingId) {
        await updateRoutine(db, editingId, {
          name,
          category,
          dailyTarget,
          description: description.trim() || null,
          startDate: startDate.trim() || null,
          endDate: endDate.trim() || null
        });
        if (time.trim()) {
          if (editingScheduleId) {
            await updateRoutineSchedule(db, editingScheduleId, { localTime: time, weekdays });
          } else {
            await addRoutineSchedule(db, editingId, { localTime: time, weekdays });
          }
        }
        resetForm();
      } else {
        const routine = await createRoutine(db, {
          name,
          category,
          dailyTarget,
          description: description.trim() || null,
          startDate: startDate.trim() || null,
          endDate: endDate.trim() || null
        });
        if (time.trim()) {
          await addRoutineSchedule(db, routine.id, { localTime: time, weekdays });
        }
        resetForm();
      }
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save routine.");
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (routine: Routine) => {
    setEditingId(routine.id);
    setName(routine.name);
    setCategory(routine.category ?? "");
    setDescription(routine.description ?? "");
    setStartDate(routine.start_date ?? "");
    setEndDate(routine.end_date ?? "");
    setTarget(String(routine.daily_target));
    setTime("");
    setWeekdays([1, 2, 3, 4, 5, 6, 0]);
    setEditingScheduleId(null);
  };

  const beginEditSchedule = (routine: Routine, schedule: RoutineSchedule) => {
    setEditingId(routine.id);
    setEditingScheduleId(schedule.id);
    setName(routine.name);
    setCategory(routine.category ?? "");
    setDescription(routine.description ?? "");
    setStartDate(routine.start_date ?? "");
    setEndDate(routine.end_date ?? "");
    setTarget(String(routine.daily_target));
    setTime(schedule.local_time);
    setWeekdays(DAYS.filter(day => schedule.weekdays_mask & (1 << day.value)).map(day => day.value));
    setError(null);
  };

  const toggleDay = (day: number) => {
    setWeekdays(current => current.includes(day)
      ? current.filter(value => value !== day)
      : [...current, day]);
  };

  const complete = async (routine: Routine) => {
    try {
      const today = localDateKey();
      const current = progress[routine.id];
      if (current && current.completed >= current.target) {
        throw new Error("Today's target is already complete.");
      }
      await recordRoutineCompletion(db, routine.id, today);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to record completion.");
    }
  };

  const undoCompletion = async (routine: Routine) => {
    try {
      await undoLatestRoutineCompletion(db, routine.id, localDateKey());
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to undo completion.");
    }
  };

  const toggleActive = async (routine: Routine) => {
    try {
      await setRoutineActive(db, routine.id, routine.is_active !== 1);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update routine.");
    }
  };

  const removeSchedule = async (scheduleId: string) => {
    try {
      await deleteRoutineSchedule(db, scheduleId);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to remove reminder.");
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>YOUR DAILY RHYTHM</Text>
        <Text style={styles.heroTitle}>Make today count.</Text>
        <Text style={styles.heroSubtitle}>Small actions. Meaningful progress.</Text>
        <View style={styles.heroFooter}>
          <View>
            <Text style={styles.heroMetric}>{routines.filter(item => item.is_active === 1).length}</Text>
            <Text style={styles.heroMetricLabel}>ACTIVE ROUTINES</Text>
          </View>
          <View style={styles.heroDivider} />
          <View>
            <Text style={styles.heroMetric}>{Object.values(progress).filter(value => value.completed >= value.target).length}</Text>
            <Text style={styles.heroMetricLabel}>GOALS COMPLETED</Text>
          </View>
        </View>
        <View style={styles.heroOrb} />
      </View>
      <View style={styles.sectionIntro}>
        <Text style={styles.title}>Your routines</Text>
        <Text style={styles.subtitle}>Consistency is built one day at a time.</Text>
        <View style={styles.notificationPanel}>
          <View style={styles.notificationRow}>
            <View style={styles.notificationCopy}>
              <Text style={styles.notificationTitle}>Routine reminders</Text>
              <Text style={styles.notificationStatus}>{notificationStatus}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => void (notificationsEnabled ? disableNotifications() : enableNotifications())} style={styles.notificationButton}>
              <Text style={styles.notificationButtonText}>{notificationsEnabled ? "Disable" : "Enable"}</Text>
            </Pressable>
          </View>
          <View style={styles.quietHeading}>
            <View style={styles.notificationCopy}>
              <Text style={styles.notificationTitle}>Quiet hours</Text>
              <Text style={styles.notificationStatus}>Suppress reminders during these hours</Text>
            </View>
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: quietHours.enabled }} onPress={() => setQuietHours(value => ({ ...value, enabled: !value.enabled }))} style={[styles.quietToggle, quietHours.enabled && styles.quietToggleActive]}>
              <Text style={[styles.quietToggleText, quietHours.enabled && styles.quietToggleTextActive]}>{quietHours.enabled ? "On" : "Off"}</Text>
            </Pressable>
          </View>
          <View style={styles.quietFields}>
            <View style={styles.quietField}>
              <Text style={styles.fieldLabel}>From</Text>
              <TextInput accessibilityLabel="Quiet hours start time" accessibilityHint="Use 24-hour HH colon MM format." value={quietHours.start} onChangeText={value => setQuietHours(current => ({ ...current, start: value }))} placeholder="22:00" keyboardType="numbers-and-punctuation" maxLength={5} style={styles.quietInput} />
            </View>
            <View style={styles.quietField}>
              <Text style={styles.fieldLabel}>Until</Text>
              <TextInput accessibilityLabel="Quiet hours end time" accessibilityHint="Use 24-hour HH colon MM format." value={quietHours.end} onChangeText={value => setQuietHours(current => ({ ...current, end: value }))} placeholder="07:00" keyboardType="numbers-and-punctuation" maxLength={5} style={styles.quietInput} />
            </View>
            <Pressable accessibilityRole="button" disabled={quietHoursSaving} onPress={() => void saveQuietHoursSettings()} style={[styles.saveQuietButton, quietHoursSaving && styles.disabled]}>
              <Text style={styles.saveQuietText}>{quietHoursSaving ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>
          <Text style={styles.quietHint}>Overnight ranges are supported. Reminders inside quiet hours are skipped, not delayed.</Text>
        </View>
      </View>

      <View style={styles.form}>
        <View style={styles.formHeading}>
          <View>
            <Text style={styles.formEyebrow}>{editingId ? "MAKE A CHANGE" : "START A GOOD HABIT"}</Text>
            <Text style={styles.formTitle}>{editingScheduleId ? "Edit reminder" : editingId ? "Edit routine" : "Create a routine"}</Text>
          </View>
          <View style={styles.formIcon}><Text style={styles.formIconText}>✦</Text></View>
        </View>
        {!editingId && !editingScheduleId ? (
          <View style={styles.templateRow}>
            {ROUTINE_TEMPLATES.map(template => (
              <Pressable
                key={template.name}
                accessibilityRole="button"
                accessibilityLabel={`Use ${template.name} template`}
                onPress={() => {
                  setName(template.name);
                  setCategory(template.category);
                  setTarget(template.target);
                }}
                style={styles.templateChip}
              >
                <Text style={styles.templateText}>{template.name}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <TextInput accessibilityLabel="Routine name" value={name} onChangeText={setName} placeholder="Routine name (e.g. Read 20 pages)" style={styles.input} maxLength={100} returnKeyType="next" />
        <TextInput accessibilityLabel="Routine category, optional" value={category} onChangeText={setCategory} placeholder="Category (optional)" style={styles.input} maxLength={60} returnKeyType="next" />
        <TextInput accessibilityLabel="Routine description, optional" value={description} onChangeText={setDescription} placeholder="Description (optional)" style={styles.input} maxLength={240} />
        <TextInput accessibilityLabel="Start date YYYY-MM-DD" value={startDate} onChangeText={setStartDate} placeholder="Start date YYYY-MM-DD (optional)" style={styles.input} maxLength={10} autoCapitalize="none" />
        <TextInput accessibilityLabel="End date YYYY-MM-DD" value={endDate} onChangeText={setEndDate} placeholder="End date YYYY-MM-DD (optional)" style={styles.input} maxLength={10} autoCapitalize="none" />
        <View style={styles.inlineFields}>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Daily target</Text>
            <TextInput accessibilityLabel="Daily target" accessibilityHint="Enter a whole number from 1 to 100." value={target} onChangeText={setTarget} keyboardType="number-pad" style={styles.smallInput} />
          </View>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>{editingScheduleId ? "Reminder time" : "Reminder time (optional)"}</Text>
            <TextInput accessibilityLabel="Reminder time" accessibilityHint="Optional 24-hour time, for example 08:00." value={time} onChangeText={setTime} placeholder="HH:mm" style={styles.smallInput} maxLength={5} keyboardType="numbers-and-punctuation" />
          </View>
        </View>
        <Text style={styles.fieldLabel}>Reminder days</Text>
        <View style={styles.daysRow}>
          {DAYS.map((day, index) => {
            const selected = weekdays.includes(day.value);
            return (
              <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Toggle ${["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][day.value]}`} accessibilityState={{ selected }} onPress={() => toggleDay(day.value)} style={[styles.day, selected && styles.daySelected]}>
                <Text style={[styles.dayText, selected && styles.dayTextSelected]}>{day.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.formActions}>
          {editingId ? <Pressable accessibilityRole="button" onPress={resetForm}><Text style={styles.cancelText}>Cancel</Text></Pressable> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={editingId ? "Save routine changes" : "Create routine"} disabled={!name.trim() || saving} onPress={() => void save()} style={[styles.primaryButton, (!name.trim() || saving) && styles.disabled]}>
            <Text style={styles.primaryButtonText}>{saving ? "Saving…" : editingScheduleId ? "Save reminder" : editingId ? "Save changes" : "Create routine"}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.listHeading}>
        <Text style={styles.sectionTitle}>Your rhythm</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showInactive }} accessibilityLabel={showInactive ? "Hide inactive routines" : "Show inactive routines"} onPress={() => setShowInactive(value => !value)} style={styles.inactiveToggle}>
          <Text style={styles.link}>{showInactive ? "Hide inactive" : "Show inactive"}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator style={styles.loader} /> : (
        <View style={styles.list}>
          {routines.length === 0 ? <Text style={styles.empty}>No routines yet. Create your first one above.</Text> : routines.map(item => {
            const itemProgress = progress[item.id] ?? { completed: 0, target: item.daily_target };
            const percent = Math.min(100, Math.round(itemProgress.completed / Math.max(1, itemProgress.target) * 100));
            const itemSchedules = schedules[item.id] ?? [];
            return (
              <View key={item.id} style={[styles.routineCard, item.is_active !== 1 && styles.inactiveCard]}>
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.routineName}>{item.name}</Text>
                    {item.category ? <Text style={styles.category}>{item.category}</Text> : null}
                  </View>
                  <Text style={styles.progressText}>{itemProgress.completed}/{itemProgress.target}</Text>
                </View>
                <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${percent}%` }]} /></View>
                <Text style={styles.progressCaption}>{percent === 100 ? "Daily target complete" : "Today's progress"}</Text>
                <View style={styles.streakRow}>
                  <Text style={styles.streakCurrent}>Current streak · {streaks[item.id]?.currentStreak ?? 0} days</Text>
                  <Text style={styles.streakBest}>Best · {streaks[item.id]?.bestStreak ?? 0} days</Text>
                </View>
                <RoutineHistoryStrip
                  completionDates={histories[item.id] ?? []}
                  adherence={adherence[item.id] ?? { completedDays: 0, restDays: 0, skippedDays: 0, windowDays: 14 }}
                  marks={marks[item.id] ?? []}
                />
                {itemSchedules.length ? (
                  <View style={styles.scheduleList}>
                    {itemSchedules.map(schedule => (
                      <View key={schedule.id} style={styles.scheduleRow}>
                        <Text style={styles.scheduleText}>{schedule.local_time} · {DAYS.filter(day => schedule.weekdays_mask & (1 << day.value)).map(day => day.label).join(" ")}</Text>
                        <View style={styles.scheduleActions}><Pressable accessibilityRole="button" accessibilityLabel={`Edit reminder at ${schedule.local_time}`} hitSlop={8} onPress={() => beginEditSchedule(item, schedule)}><Text style={styles.link}>Edit</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove reminder at ${schedule.local_time}`} hitSlop={8} onPress={() => void removeSchedule(schedule.id)}><Text style={styles.removeText}>Remove</Text></Pressable></View>
                      </View>
                    ))}
                  </View>
                ) : <Text style={styles.noSchedule}>No reminder schedule</Text>}
                <View style={styles.cardActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Log completion for ${item.name}`} disabled={item.is_active !== 1 || percent === 100} onPress={() => void complete(item)} style={[styles.completeButton, (item.is_active !== 1 || percent === 100) && styles.disabled]}>
                    <Text style={styles.completeText}>{percent === 100 ? "Completed today" : "+ Log completion"}</Text>
                  </Pressable>
                  {itemProgress.completed > 0 ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Undo latest completion for ${item.name}`} hitSlop={8} onPress={() => void undoCompletion(item)}>
                      <Text style={styles.link}>Undo</Text>
                    </Pressable>
                  ) : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={`Mark rest day for ${item.name}`} hitSlop={8} onPress={() => { void markRoutineDay(db, item.id, "rest").then(refresh); }}><Text style={styles.link}>Rest</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Skip ${item.name} today`} hitSlop={8} onPress={() => { void markRoutineDay(db, item.id, "skipped").then(refresh); }}><Text style={styles.link}>Skip</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} hitSlop={8} onPress={() => beginEdit(item)}><Text style={styles.link}>Edit</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${item.is_active === 1 ? "Pause" : "Activate"} ${item.name}`} hitSlop={8} onPress={() => void toggleActive(item)}><Text style={styles.link}>{item.is_active === 1 ? "Pause" : "Activate"}</Text></Pressable>
                </View>
                {(marks[item.id] ?? []).length ? (
                  <Text style={styles.markHistory}>
                    Recent marks: {(marks[item.id] ?? []).slice(0, 5).map(entry => `${entry.local_date} ${entry.mark}`).join(" · ")}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  pageContent: { paddingHorizontal: spacing.page, paddingTop: 18, paddingBottom: 36 },
  hero: { backgroundColor: colors.hero, borderRadius: radii.card + 2, padding: 20, overflow: "hidden", marginBottom: 20 },
  heroEyebrow: { color: colors.heroMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1.8 },
  heroTitle: { color: colors.white, fontSize: 27, fontWeight: "800", marginTop: 10, letterSpacing: -0.5 },
  heroSubtitle: { color: colors.heroSubtle, fontSize: 13, marginTop: 5 },
  heroFooter: { flexDirection: "row", alignItems: "center", gap: 24, marginTop: 18 },
  heroMetric: { color: colors.white, fontSize: 24, fontWeight: "800" },
  heroMetricLabel: { color: colors.onHeroMuted, fontSize: 9, fontWeight: "700", letterSpacing: 1, marginTop: 3 },
  heroDivider: { width: 1, height: 34, backgroundColor: colors.heroDivider },
  heroOrb: { position: "absolute", width: 150, height: 150, borderRadius: 75, backgroundColor: colors.violet, opacity: 0.25, right: -48, top: -55 },
  sectionIntro: { marginBottom: 16 },
  notificationPanel: { marginTop: 12, padding: 14, borderRadius: radii.card - 4, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 12 },
  notificationRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  notificationCopy: { flex: 1, gap: 3 },
  notificationTitle: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  notificationStatus: { color: colors.textMuted, fontSize: 11 },
  notificationButton: { minHeight: 44, minWidth: 76, justifyContent: "center", alignItems: "center", paddingHorizontal: 16, borderRadius: radii.control, backgroundColor: colors.violet },
  notificationButtonText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  quietHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  quietToggle: { minWidth: 52, height: 32, alignItems: "center", justifyContent: "center", borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  quietToggleActive: { backgroundColor: colors.violet, borderColor: colors.violet },
  quietToggleText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  quietToggleTextActive: { color: colors.white },
  quietFields: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  quietField: { flex: 1, gap: 4 },
  quietInput: { borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 8, color: colors.ink, fontSize: 13, backgroundColor: colors.surface },
  saveQuietButton: { minHeight: 38, justifyContent: "center", paddingHorizontal: 13, borderRadius: 9, backgroundColor: colors.brand },
  saveQuietText: { color: colors.white, fontSize: 11, fontWeight: "700" },
  quietHint: { color: colors.textMuted, fontSize: 10, lineHeight: 14 },
  title: { color: colors.ink, fontSize: 25, fontWeight: "800", letterSpacing: -0.4 },
  subtitle: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  form: { backgroundColor: colors.surface, padding: 16, borderRadius: radii.card, gap: 13, borderWidth: 1, borderColor: colors.border },
  formHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 2 },
  templateRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  templateChip: { backgroundColor: colors.violetSoft, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 9, minHeight: 36, justifyContent: "center" },
  templateText: { color: colors.violet, fontSize: 11, fontWeight: "700" },
  formEyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.4, marginBottom: 4 },
  formTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  formIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.violetSoft, alignItems: "center", justifyContent: "center" },
  formIconText: { color: colors.violet, fontSize: 21, fontWeight: "700" },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 13, paddingVertical: 12, color: colors.ink, fontSize: 15, backgroundColor: colors.canvas, minHeight: 48 },
  inlineFields: { flexDirection: "row", gap: 10 },
  field: { flex: 1, gap: 5 },
  fieldLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  smallInput: { borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, color: colors.ink, fontSize: 14 },
  daysRow: { flexDirection: "row", justifyContent: "space-between" },
  day: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" },
  daySelected: { backgroundColor: colors.violet },
  dayText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  dayTextSelected: { color: colors.white },
  formActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 16 },
  primaryButton: { backgroundColor: colors.violet, paddingHorizontal: 18, paddingVertical: 13, borderRadius: radii.control, minHeight: 46, justifyContent: "center" },
  primaryButtonText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  cancelText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  disabled: { opacity: 0.4 },
  inactiveToggle: { minHeight: 40, justifyContent: "center", paddingHorizontal: 6 },
  listHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 20, marginBottom: 10 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: "700" },
  link: { color: colors.violet, fontSize: 12, fontWeight: "700" },
  list: { gap: 10, paddingBottom: 28 },
  routineCard: { backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.card, gap: 10, borderWidth: 1, borderColor: colors.border },
  inactiveCard: { opacity: 0.65 },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitleWrap: { flex: 1, gap: 3 },
  routineName: { color: colors.ink, fontSize: 16, fontWeight: "800", letterSpacing: -0.2 },
  category: { color: colors.textMuted, fontSize: 11 },
  markHistory: { color: colors.textMuted, fontSize: 10, marginTop: 8, lineHeight: 14 },
  progressText: { color: colors.violet, fontSize: 13, fontWeight: "800" },
  progressTrack: { height: 7, backgroundColor: colors.surfaceMuted, borderRadius: 5, overflow: "hidden" },
  progressFill: { height: 7, backgroundColor: colors.emerald, borderRadius: 5 },
  progressCaption: { color: colors.textMuted, fontSize: 10 },
  streakRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 2, marginBottom: 4 },
  streakCurrent: { color: colors.inkSoft, fontSize: 10, fontWeight: "700" },
  streakBest: { color: colors.textMuted, fontSize: 10, fontWeight: "600" },
  scheduleList: { gap: 5 },
  scheduleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  scheduleActions: { flexDirection: "row", alignItems: "center", gap: 16 },
  scheduleText: { color: colors.inkSoft, fontSize: 11 },
  removeText: { color: colors.violet, fontSize: 10, fontWeight: "600" },
  noSchedule: { color: colors.textMuted, fontSize: 11, fontStyle: "italic" },
  cardActions: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 4 },
  completeButton: { minHeight: 44, justifyContent: "center", backgroundColor: colors.emeraldSoft, paddingHorizontal: 13, paddingVertical: 9, borderRadius: radii.control },
  completeText: { color: colors.emerald, fontSize: 12, fontWeight: "800" },
  empty: { color: colors.textMuted, textAlign: "center", paddingVertical: 22, fontSize: 12 },
  error: { color: colors.danger, fontSize: 12, marginBottom: 6 },
  loader: { marginTop: 20 }
});
}

