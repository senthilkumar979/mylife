import { useCallback, useEffect, useState, useMemo } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { createPersonalMilestone, deletePersonalMilestone, listPersonalMilestones, setPersonalMilestoneStatus, updatePersonalMilestone, type MilestoneCategory, type PersonalMilestone, type PersonalMilestoneInput } from "../database/repository";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";

const categories: { value: MilestoneCategory; label: string }[] = [
  { value: "personal", label: "Personal" }, { value: "family", label: "Family" },
  { value: "learning", label: "Learning" }, { value: "career", label: "Career" },
  { value: "health", label: "Health" }, { value: "finance", label: "Finance" },
  { value: "other", label: "Other" }
];
type Draft = { title: string; description: string; category: MilestoneCategory; targetDate: string; progress: string };
const emptyDraft: Draft = { title: "", description: "", category: "personal", targetDate: "", progress: "0" };
type Props = { onBack: () => void };
function daysUntil(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

export function MilestonesScreen({ onBack }: Props) {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const db = useSQLiteContext();
  const [items, setItems] = useState<PersonalMilestone[]>([]);
  const [filter, setFilter] = useState<"active" | "paused" | "completed" | "all">("active");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setItems(await listPersonalMilestones(db, filter));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load milestones.");
    } finally { setLoading(false); }
  }, [db, filter]);
  useEffect(() => { void refresh(); }, [refresh]);

  const save = async () => {
    if (saving) return;
    try {
      setSaving(true);
      const progress = Number(draft.progress);
      if (!/^\d{1,3}$/.test(draft.progress) || progress < 0 || progress > 100) throw new Error("Progress must be a whole number from 0 to 100.");
      const input: PersonalMilestoneInput = {
        title: draft.title, description: draft.description, category: draft.category,
        targetDate: draft.targetDate.trim() || null, progress
      };
      if (editingId) await updatePersonalMilestone(db, editingId, input);
      else await createPersonalMilestone(db, input);
      setDraft(emptyDraft); setEditingId(null); setShowForm(false);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save milestone."); }
    finally { setSaving(false); }
  };

  const edit = (item: PersonalMilestone) => {
    setDraft({ title: item.title, description: item.description || "", category: item.category, targetDate: item.target_date || "", progress: String(item.progress) });
    setEditingId(item.id); setShowForm(true);
  };
  const remove = (item: PersonalMilestone) => Alert.alert("Delete milestone?", "This permanently removes the milestone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: () => { void deletePersonalMilestone(db, item.id).then(refresh).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to delete milestone.")); } }
  ]);
  const input = (label: string, key: "title" | "description" | "targetDate" | "progress", placeholder: string, multiline = false) => (
    <View style={styles.field} key={key}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput value={draft[key]} onChangeText={value => setDraft(current => ({ ...current, [key]: value }))} placeholder={placeholder} placeholderTextColor={colors.textMuted} style={[styles.input, multiline && styles.multiline]} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} keyboardType={key === "progress" ? "number-pad" : "default"} />
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={onBack}><Text style={styles.back}>‹  Today</Text></Pressable>
        <Text style={styles.eyebrow}>WHAT MATTERS TO YOU</Text>
        <Text style={styles.title}>Milestones</Text>
        <Text style={styles.subtitle}>Keep meaningful goals visible. Progress at your pace.</Text>
        <Pressable style={styles.primary} onPress={() => { setDraft(emptyDraft); setEditingId(null); setShowForm(value => !value); }}><Text style={styles.primaryText}>{showForm && !editingId ? "Close form" : "Add milestone  +"}</Text></Pressable>
        {showForm ? <View style={styles.form}>
          <Text style={styles.sectionTitle}>{editingId ? "Edit milestone" : "New milestone"}</Text>
          {input("TITLE", "title", "What do you want to achieve?")}
          {input("DESCRIPTION", "description", "Optional details or next steps", true)}
          <Text style={styles.fieldLabel}>CATEGORY</Text>
          <View style={styles.chips}>{categories.map(item => <Pressable key={item.value} onPress={() => setDraft(current => ({ ...current, category: item.value }))} style={[styles.chip, draft.category === item.value && styles.chipActive]}><Text style={styles.chipText}>{item.label}</Text></Pressable>)}</View>
          {input("TARGET DATE", "targetDate", "YYYY-MM-DD")}
          {input("PROGRESS (%)", "progress", "0")}
          <Pressable disabled={saving} onPress={() => void save()} style={[styles.primary, saving && styles.disabled]}><Text style={styles.primaryText}>{saving ? "Saving…" : "Save milestone"}</Text></Pressable>
          <Pressable onPress={() => { setShowForm(false); setEditingId(null); setDraft(emptyDraft); }}><Text style={styles.cancel}>Cancel</Text></Pressable>
        </View> : null}
        <View style={styles.filters}>{(["active", "paused", "completed", "all"] as const).map(value => <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}><Text style={styles.filterText}>{value === "all" ? "All" : value[0].toUpperCase() + value.slice(1)}</Text></Pressable>)}</View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator color={colors.violet} style={styles.loader} /> : null}
        {!loading && !items.length ? <View style={styles.empty}><Text style={styles.sectionTitle}>No milestones here yet.</Text><Text style={styles.emptyText}>Add a goal that matters to you, whether it is personal, family, learning or career-related.</Text></View> : null}
        {items.map(item => {
          const remaining = item.target_date ? daysUntil(item.target_date) : null;
          return <View key={item.id} style={styles.card}>
            <View style={styles.cardTop}><Text style={styles.category}>{item.category.toUpperCase()}</Text><Text style={styles.status}>{item.status.toUpperCase()}</Text></View>
            <Text style={styles.cardTitle}>{item.title}</Text>
            {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
            {item.target_date ? <Text style={styles.target}>{remaining! > 0 ? `${remaining} days remaining` : remaining === 0 ? "Target date is today" : `${Math.abs(remaining!)} days overdue`} · {item.target_date}</Text> : null}
            <View style={styles.progressRow}><Text style={styles.progressLabel}>PROGRESS</Text><Text style={styles.progressValue}>{item.progress}%</Text></View>
            <View style={styles.track}><View style={[styles.fill, { width: `${item.progress}%` }]} /></View>
            <View style={styles.actions}>
              <Pressable onPress={() => edit(item)}><Text style={styles.action}>Edit</Text></Pressable>
              {item.status === "active" ? <Pressable onPress={() => void setPersonalMilestoneStatus(db, item.id, "paused").then(refresh)}><Text style={styles.action}>Pause</Text></Pressable> : item.status === "paused" ? <Pressable onPress={() => void setPersonalMilestoneStatus(db, item.id, "active").then(refresh)}><Text style={styles.action}>Resume</Text></Pressable> : null}
              {item.status === "active" || item.status === "paused" ? <Pressable onPress={() => void setPersonalMilestoneStatus(db, item.id, "cancelled").then(refresh)}><Text style={styles.action}>Cancel</Text></Pressable> : null}
              <Pressable onPress={() => remove(item)}><Text style={styles.delete}>Delete</Text></Pressable>
            </View>
          </View>;
        })}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 16, paddingBottom: 28, gap: 12 },
  back: { color: colors.violet, fontSize: 13, fontWeight: "800", paddingVertical: 5 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.6 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  primary: { minHeight: 48, backgroundColor: colors.violet, borderRadius: radii.control, alignItems: "center", justifyContent: "center", paddingVertical: 13, paddingHorizontal: 16 },
  primaryText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.5 },
  form: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  field: { gap: 5 },
  fieldLabel: { color: colors.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 0.7 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 13, paddingVertical: 12, color: colors.ink, fontSize: 14, backgroundColor: colors.canvas },
  multiline: { minHeight: 65, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radii.pill },
  chipActive: { backgroundColor: colors.violetSoft },
  chipText: { color: colors.inkSoft, fontSize: 10, fontWeight: "700" },
  cancel: { color: colors.textMuted, textAlign: "center", fontSize: 11, fontWeight: "700" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  filter: { minHeight: 40, justifyContent: "center", backgroundColor: colors.surfaceMuted, borderRadius: radii.pill, paddingHorizontal: 14, paddingVertical: 9 },
  filterActive: { backgroundColor: colors.violetSoft },
  filterText: { color: colors.inkSoft, fontSize: 10, fontWeight: "700" },
  loader: { marginVertical: 10 },
  error: { color: colors.danger, fontSize: 11 },
  empty: { backgroundColor: colors.surface, borderRadius: 15, padding: 17, gap: 5 },
  emptyText: { color: colors.textMuted, fontSize: 11, lineHeight: 17 },
  card: { backgroundColor: colors.surface, borderRadius: radii.card - 4, borderWidth: 1, borderColor: colors.border, padding: 17, gap: 11 },
  cardTop: { flexDirection: "row", justifyContent: "space-between" },
  category: { color: colors.violet, fontSize: 9, fontWeight: "900", letterSpacing: 0.9 },
  status: { color: colors.textMuted, fontSize: 9, fontWeight: "800" },
  cardTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  description: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  target: { color: colors.coral, fontSize: 10, fontWeight: "700" },
  progressRow: { flexDirection: "row", justifyContent: "space-between" },
  progressLabel: { color: colors.textMuted, fontSize: 9, fontWeight: "800" },
  progressValue: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  track: { height: 6, backgroundColor: colors.surfaceMuted, borderRadius: 5, overflow: "hidden" },
  fill: { height: 6, backgroundColor: colors.emerald, borderRadius: 5 },
  actions: { flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 15, paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  action: { color: colors.violet, fontSize: 10, fontWeight: "800" },
  delete: { color: colors.danger, fontSize: 10, fontWeight: "700" }
});
}

