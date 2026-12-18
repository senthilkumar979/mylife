import { useCallback, useEffect, useState, useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { getYearInReview, type YearInReview } from "../database/repository";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";

type Props = { onBack: () => void };
const currentYear = new Date().getFullYear();
const formatMoney = (minor: number, currency: string) => new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours ? `${hours}h ${remaining}m` : `${remaining}m`;
};

export function YearInReviewScreen({ onBack }: Props) {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const db = useSQLiteContext();
  const [year, setYear] = useState(currentYear);
  const [review, setReview] = useState<YearInReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      setReview(await getYearInReview(db, year));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to build your year in review.");
    } finally { setLoading(false); }
  }, [db, year]);
  useEffect(() => { void refresh(); }, [refresh]);

  const metric = (label: string, value: string | number, detail?: string) => (
    <View style={styles.metric} key={label}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
      {detail ? <Text style={styles.metricDetail}>{detail}</Text> : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={onBack} accessibilityRole="button"><Text style={styles.back}>‹  Today</Text></Pressable>
        <Text style={styles.eyebrow}>YOUR PERSONAL RECAP</Text>
        <Text style={styles.title}>{year}, in review.</Text>
        <Text style={styles.subtitle}>A reflection of the moments you chose to record in MyLife.</Text>
        <View style={styles.yearPicker}>
          <Pressable accessibilityLabel="Previous year" onPress={() => setYear(value => value - 1)} style={styles.yearButton}><Text style={styles.yearArrow}>‹</Text></Pressable>
          <Text style={styles.yearText}>{year}</Text>
          <Pressable accessibilityLabel="Next year" disabled={year >= currentYear} onPress={() => setYear(value => Math.min(currentYear, value + 1))} style={[styles.yearButton, year >= currentYear && styles.disabled]}><Text style={styles.yearArrow}>›</Text></Pressable>
        </View>
        {loading ? <ActivityIndicator color={colors.violet} style={styles.loader} /> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {!loading && review ? <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Consistency</Text>
            <View style={styles.grid}>
              {metric("Routine check-ins", review.routineCompletions)}
              {metric("Days with a routine", review.routineDaysCompleted)}
              {metric("Routines practised", review.routinesUsed)}
              {metric("Tasks completed", review.tasksCompleted, `${review.tasksCreated} created`)}
            </View>
          </View>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Learning</Text>
            <View style={styles.grid}>
              {metric("Books completed", review.booksCompleted)}
              {metric("Reading sessions", review.readingSessions)}
              {metric("Pages read", review.pagesRead)}
              {metric("Time spent reading", formatMinutes(review.minutesRead))}
            </View>
          </View>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Things worth keeping</Text>
            <View style={styles.grid}>
              {metric("Wisdom saved", review.wisdomSaved)}
              {metric("Quick captures", review.capturesCreated)}
            </View>
          </View>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Money recorded</Text>
            {review.money.length ? review.money.map(item => (
              <View key={item.currency} style={styles.moneyCard}>
                <Text style={styles.moneyCurrency}>{item.currency}</Text>
                <View style={styles.moneyRow}><Text style={styles.moneyLabel}>Income</Text><Text style={styles.moneyValue}>{formatMoney(item.incomeMinor, item.currency)}</Text></View>
                <View style={styles.moneyRow}><Text style={styles.moneyLabel}>Expenses</Text><Text style={styles.moneyValue}>{formatMoney(item.expenseMinor, item.currency)}</Text></View>
                <Text style={styles.metricDetail}>{item.transactionCount} transactions · kept separate by currency</Text>
              </View>
            )) : <Text style={styles.empty}>No transactions recorded for this year.</Text>}
          </View>
          <Text style={styles.disclaimer}>This recap uses only records saved in MyLife. It is not a complete account of your year, and missing records are not treated as zero activity in real life.</Text>
        </> : null}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 18, paddingBottom: 38, gap: 15 },
  back: { color: colors.violet, fontSize: 13, fontWeight: "800", paddingVertical: 5 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.6, marginTop: 8 },
  title: { color: colors.ink, fontSize: 32, fontWeight: "800", letterSpacing: -0.7 },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
  yearPicker: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24, backgroundColor: colors.surface, borderRadius: radii.card, padding: 8, borderWidth: 1, borderColor: colors.border },
  yearButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radii.control, backgroundColor: colors.surfaceMuted },
  yearArrow: { color: colors.ink, fontSize: 24 },
  yearText: { color: colors.ink, fontSize: 18, fontWeight: "800", minWidth: 54, textAlign: "center" },
  disabled: { opacity: 0.3 },
  loader: { marginVertical: 18 },
  error: { color: colors.danger, fontSize: 12 },
  section: { gap: 11 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  metric: { width: "48%", flexGrow: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radii.card - 5, padding: 16, gap: 5 },
  metricValue: { color: colors.ink, fontSize: 25, fontWeight: "800", letterSpacing: -0.5 },
  metricLabel: { color: colors.inkSoft, fontSize: 10, fontWeight: "700" },
  metricDetail: { color: colors.textMuted, fontSize: 9, marginTop: 2 },
  moneyCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radii.card - 5, padding: 16, gap: 10 },
  moneyCurrency: { color: colors.violet, fontSize: 11, fontWeight: "900" },
  moneyRow: { flexDirection: "row", justifyContent: "space-between" },
  moneyLabel: { color: colors.textMuted, fontSize: 11 },
  moneyValue: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  empty: { color: colors.textMuted, fontSize: 11, padding: 10 },
  disclaimer: { color: colors.textMuted, fontSize: 9, lineHeight: 14, marginTop: 4 }
});
}

