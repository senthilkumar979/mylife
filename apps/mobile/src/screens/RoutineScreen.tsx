import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import {
  addRoutineSchedule,
  createRoutine,
  deleteRoutineSchedule,
  getRoutineDailyProgress,
  listRoutineSchedules,
  listRoutines,
  recordRoutineCompletion,
  setRoutineActive,
  updateRoutine,
  type Routine,
  type RoutineSchedule
} from "../database/repository";

const DAYS = [
  { label: "S", value: 0 }, { label: "M", value: 1 }, { label: "T", value: 2 },
  { label: "W", value: 3 }, { label: "T", value: 4 }, { label: "F", value: 5 },
  { label: "S", value: 6 }
];

function localDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function RoutineScreen() {
  const db = useSQLiteContext();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [schedules, setSchedules] = useState<Record<string, RoutineSchedule[]>>({});
  const [progress, setProgress] = useState<Record<string, { completed: number; target: number }>>({});
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [target, setTarget] = useState("1");
  const [time, setTime] = useState("08:00");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load routines.");
    } finally {
      setLoading(false);
    }
  }, [db, showInactive]);

  useEffect(() => { void refresh(); }, [refresh]);

  const resetForm = () => {
    setName("");
    setCategory("");
    setTarget("1");
    setTime("08:00");
    setWeekdays([1, 2, 3, 4, 5, 6, 0]);
    setEditingId(null);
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
        await updateRoutine(db, editingId, { name, category, dailyTarget });
        const existing = schedules[editingId] ?? [];
        if (time.trim()) {
          await addRoutineSchedule(db, editingId, { localTime: time, weekdays });
        }
        resetForm();
      } else {
        const routine = await createRoutine(db, { name, category, dailyTarget });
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
    setTarget(String(routine.daily_target));
    setTime("");
    setWeekdays([1, 2, 3, 4, 5, 6, 0]);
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

  const toggleActive = async (routine: Routine) => {
    await setRoutineActive(db, routine.id, routine.is_active !== 1);
    await refresh();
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
    <View style={styles.container}>
      <Text style={styles.title}>Routines</Text>
      <Text style={styles.subtitle}>Build consistency, one day at a time.</Text>

      <View style={styles.form}>
        <Text style={styles.formTitle}>{editingId ? "Edit routine" : "New routine"}</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Routine name (e.g. Read 20 pages)" style={styles.input} maxLength={100} />
        <TextInput value={category} onChangeText={setCategory} placeholder="Category (optional)" style={styles.input} maxLength={60} />
        <View style={styles.inlineFields}>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Daily target</Text>
            <TextInput value={target} onChangeText={setTarget} keyboardType="number-pad" style={styles.smallInput} />
          </View>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Reminder time (optional)</Text>
            <TextInput value={time} onChangeText={setTime} placeholder="HH:mm" style={styles.smallInput} maxLength={5} />
          </View>
        </View>
        <Text style={styles.fieldLabel}>Reminder days</Text>
        <View style={styles.daysRow}>
          {DAYS.map((day, index) => {
            const selected = weekdays.includes(day.value);
            return (
              <Pressable key={index} onPress={() => toggleDay(day.value)} style={[styles.day, selected && styles.daySelected]}>
                <Text style={[styles.dayText, selected && styles.dayTextSelected]}>{day.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.formActions}>
          {editingId ? <Pressable onPress={resetForm}><Text style={styles.cancelText}>Cancel</Text></Pressable> : null}
          <Pressable disabled={!name.trim() || saving} onPress={() => void save()} style={[styles.primaryButton, (!name.trim() || saving) && styles.disabled]}>
            <Text style={styles.primaryButtonText}>{saving ? "Saving…" : editingId ? "Save changes" : "Create routine"}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.listHeading}>
        <Text style={styles.sectionTitle}>Your routines</Text>
        <Pressable onPress={() => setShowInactive(value => !value)}>
          <Text style={styles.link}>{showInactive ? "Hide inactive" : "Show inactive"}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator style={styles.loader} /> : (
        <FlatList
          data={routines}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.empty}>No routines yet. Create your first one above.</Text>}
          renderItem={({ item }) => {
            const itemProgress = progress[item.id] ?? { completed: 0, target: item.daily_target };
            const percent = Math.min(100, Math.round(itemProgress.completed / Math.max(1, itemProgress.target) * 100));
            const itemSchedules = schedules[item.id] ?? [];
            return (
              <View style={[styles.routineCard, item.is_active !== 1 && styles.inactiveCard]}>
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.routineName}>{item.name}</Text>
                    {item.category ? <Text style={styles.category}>{item.category}</Text> : null}
                  </View>
                  <Text style={styles.progressText}>{itemProgress.completed}/{itemProgress.target}</Text>
                </View>
                <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${percent}%` }]} /></View>
                <Text style={styles.progressCaption}>{percent === 100 ? "Daily target complete" : "Today's progress"}</Text>
                {itemSchedules.length ? (
                  <View style={styles.scheduleList}>
                    {itemSchedules.map(schedule => (
                      <View key={schedule.id} style={styles.scheduleRow}>
                        <Text style={styles.scheduleText}>{schedule.local_time} · {DAYS.filter(day => schedule.weekdays_mask & (1 << day.value)).map(day => day.label).join(" ")}</Text>
                        <Pressable onPress={() => void removeSchedule(schedule.id)}><Text style={styles.removeText}>Remove</Text></Pressable>
                      </View>
                    ))}
                  </View>
                ) : <Text style={styles.noSchedule}>No reminder schedule</Text>}
                <View style={styles.cardActions}>
                  <Pressable disabled={item.is_active !== 1 || percent === 100} onPress={() => void complete(item)} style={[styles.completeButton, (item.is_active !== 1 || percent === 100) && styles.disabled]}>
                    <Text style={styles.completeText}>{percent === 100 ? "Completed today" : "+ Log completion"}</Text>
                  </Pressable>
                  <Pressable onPress={() => beginEdit(item)}><Text style={styles.link}>Edit</Text></Pressable>
                  <Pressable onPress={() => void toggleActive(item)}><Text style={styles.link}>{item.is_active === 1 ? "Pause" : "Activate"}</Text></Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F7F7F5", paddingHorizontal: 20, paddingTop: 18 },
  title: { color: "#20201F", fontSize: 28, fontWeight: "700" },
  subtitle: { color: "#706D67", fontSize: 13, marginTop: 4, marginBottom: 16 },
  form: { backgroundColor: "#FFFFFF", padding: 14, borderRadius: 16, gap: 10 },
  formTitle: { color: "#292825", fontSize: 16, fontWeight: "700" },
  input: { borderWidth: 1, borderColor: "#E8E5E0", borderRadius: 10, paddingHorizontal: 11, paddingVertical: 10, color: "#292825", fontSize: 14 },
  inlineFields: { flexDirection: "row", gap: 10 },
  field: { flex: 1, gap: 5 },
  fieldLabel: { color: "#77736D", fontSize: 11, fontWeight: "600" },
  smallInput: { borderWidth: 1, borderColor: "#E8E5E0", borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, color: "#292825", fontSize: 14 },
  daysRow: { flexDirection: "row", justifyContent: "space-between" },
  day: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#F0EEEA", alignItems: "center", justifyContent: "center" },
  daySelected: { backgroundColor: "#A04E73" },
  dayText: { color: "#6F6B65", fontSize: 11, fontWeight: "700" },
  dayTextSelected: { color: "#FFFFFF" },
  formActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 16 },
  primaryButton: { backgroundColor: "#A04E73", paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10 },
  primaryButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  cancelText: { color: "#77736D", fontSize: 12, fontWeight: "600" },
  disabled: { opacity: 0.4 },
  listHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 20, marginBottom: 10 },
  sectionTitle: { color: "#292825", fontSize: 18, fontWeight: "700" },
  link: { color: "#A04E73", fontSize: 12, fontWeight: "700" },
  list: { gap: 10, paddingBottom: 28 },
  routineCard: { backgroundColor: "#FFFFFF", borderRadius: 14, padding: 14, gap: 8 },
  inactiveCard: { opacity: 0.65 },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitleWrap: { flex: 1, gap: 3 },
  routineName: { color: "#292825", fontSize: 15, fontWeight: "700" },
  category: { color: "#8B867E", fontSize: 11 },
  progressText: { color: "#A04E73", fontSize: 13, fontWeight: "800" },
  progressTrack: { height: 6, backgroundColor: "#EEECE8", borderRadius: 4, overflow: "hidden" },
  progressFill: { height: 6, backgroundColor: "#A04E73", borderRadius: 4 },
  progressCaption: { color: "#89847D", fontSize: 10 },
  scheduleList: { gap: 5 },
  scheduleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  scheduleText: { color: "#6E6A64", fontSize: 11 },
  removeText: { color: "#A04E73", fontSize: 10, fontWeight: "600" },
  noSchedule: { color: "#96928C", fontSize: 11, fontStyle: "italic" },
  cardActions: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 4 },
  completeButton: { backgroundColor: "#F4E5EC", paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9 },
  completeText: { color: "#923D65", fontSize: 11, fontWeight: "700" },
  empty: { color: "#858078", textAlign: "center", paddingVertical: 22, fontSize: 12 },
  error: { color: "#B42318", fontSize: 12, marginBottom: 6 },
  loader: { marginTop: 20 }
});
