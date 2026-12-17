import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { listQuickCaptures, listRoutines, getRoutineDailyProgress, getRoutineStreakStats, type QuickCapture, type Routine } from "../database/repository";
import { BottomTabBar, type AppTab } from "../components/BottomTabBar";
import { SurfaceCard } from "../components/SurfaceCard";
import { SectionHeading } from "../components/SectionHeading";
import { TodayFocusSection } from "../components/TodayFocusSection";
import { colors, radii, spacing } from "../design/tokens";

type Props = { onNavigate: (tab: AppTab) => void };

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function dateLabel() {
  return new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());
}

export function DashboardScreen({ onNavigate }: Props) {
  const db = useSQLiteContext();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [inbox, setInbox] = useState<QuickCapture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [routineRows, captureRows] = await Promise.all([
        listRoutines(db),
        listQuickCaptures(db, "inbox")
      ]);
      const today = localDateKey();
      const progressRows = await Promise.all(
        routineRows.map(routine => getRoutineDailyProgress(db, routine.id, today))
      );
      setRoutines(routineRows);
      setCompletedCount(progressRows.filter(item => item.isComplete).length);
      const streakRows = await Promise.all(routineRows.map(routine => getRoutineStreakStats(db, routine.id, today)));
      setBestStreak(streakRows.reduce((best, item) => Math.max(best, item.bestStreak), 0));
      setInbox(captureRows.slice(0, 3));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your overview.");
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => { void refresh(); }, [refresh]);

  const total = routines.length;
  const percent = total ? Math.round((completedCount / total) * 100) : 0;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.date}>{dateLabel().toUpperCase()}</Text>
            <Text style={styles.greeting}>{greeting()}.</Text>
            <Text style={styles.subheading}>A little progress adds up.</Text>
          </View>
          <View style={styles.avatar}><Text style={styles.avatarText}>M</Text></View>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroGlow} />
          <Text style={styles.heroEyebrow}>YOUR DAY, IN FOCUS</Text>
          <Text style={styles.heroTitle}>Make room for what matters.</Text>
          <Text style={styles.heroCopy}>Show up for the small things. The bigger picture follows.</Text>
          <View style={styles.heroStats}>
            <View>
              <Text style={styles.heroNumber}>{loading ? "—" : `${completedCount}/${total}`}</Text>
              <Text style={styles.heroLabel}>ROUTINES COMPLETE</Text>
            </View>
            <View style={styles.heroSeparator} />
            <View style={styles.progressColumn}>
              <Text style={styles.heroNumber}>{loading ? "—" : `${percent}%`}</Text>
              <Text style={styles.heroLabel}>DAILY PROGRESS</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${percent}%` }]} />
          </View>
        </View>

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator style={styles.loader} color={colors.violet} /> : null}

        {!loading && !error ? <TodayFocusSection db={db} onOpenTasks={() => onNavigate("tasks")} /> : null}

        <SectionHeading title="Your space" detail="Pick up where you left off" />

        <View style={styles.featureGrid}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Routines. ${loading ? "Loading" : `${total} active`}. View routines.`} onPress={() => onNavigate("routines")} style={styles.featurePressable}>
            <SurfaceCard accent={colors.emerald} style={styles.featureCard}>
              <View style={[styles.featureIcon, { backgroundColor: colors.emeraldSoft }]}><Text style={[styles.featureGlyph, { color: colors.emerald }]}>◷</Text></View>
              <Text style={styles.featureTitle}>Routines</Text>
              <Text style={styles.featureMetric}>{loading ? "—" : `${total} active`}</Text>
              <Text style={styles.featureStreak}>{loading ? " " : `Personal best · ${bestStreak} days`}</Text>
              <Text style={styles.featureDescription}>Build a rhythm that lasts.</Text>
              <Text style={styles.featureLink}>View routines  →</Text>
            </SurfaceCard>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Quick capture. Open inbox." onPress={() => onNavigate("capture")} style={styles.featurePressable}>
            <SurfaceCard accent={colors.violet} style={styles.featureCard}>
              <View style={[styles.featureIcon, { backgroundColor: colors.violetSoft }]}><Text style={[styles.featureGlyph, { color: colors.violet }]}>✦</Text></View>
              <Text style={styles.featureTitle}>Quick capture</Text>
              <Text style={styles.featureMetric}>{loading ? "—" : `${inbox.length} recent`}</Text>
              <Text style={styles.featureDescription}>Keep ideas from slipping away.</Text>
              <Text style={styles.featureLink}>Open inbox  →</Text>
            </SurfaceCard>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onNavigate("reading")} style={styles.featurePressable}>
            <SurfaceCard accent={colors.coral} style={styles.featureCard}>
              <View style={[styles.featureIcon, { backgroundColor: colors.coralSoft }]}><Text style={[styles.featureGlyph, { color: colors.coral }]}>▤</Text></View>
              <Text style={styles.featureTitle}>Reading</Text>
              <Text style={styles.featureMetric}>Personal library</Text>
              <Text style={styles.featureDescription}>Track pages and keep ideas from books.</Text>
              <Text style={styles.featureLink}>Open library  →</Text>
            </SurfaceCard>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onNavigate("expenses")} style={styles.featurePressable}>
            <SurfaceCard accent={colors.emerald} style={styles.featureCard}>
              <View style={[styles.featureIcon, { backgroundColor: colors.emeraldSoft }]}><Text style={[styles.featureGlyph, { color: colors.emerald }]}>€</Text></View>
              <Text style={styles.featureTitle}>Expenses</Text>
              <Text style={styles.featureMetric}>Income & spending</Text>
              <Text style={styles.featureDescription}>Keep a simple record of your money.</Text>
              <Text style={styles.featureLink}>Open ledger  →</Text>
            </SurfaceCard>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onNavigate("wisdom")} style={styles.featurePressable}>
            <SurfaceCard accent={colors.amber} style={styles.featureCard}>
              <View style={[styles.featureIcon, { backgroundColor: colors.amberSoft }]}><Text style={[styles.featureGlyph, { color: colors.amber }]}>✦</Text></View>
              <Text style={styles.featureTitle}>Random Wisdom</Text>
              <Text style={styles.featureMetric}>Your saved words</Text>
              <Text style={styles.featureDescription}>Return to quotes and lessons that matter.</Text>
              <Text style={styles.featureLink}>Open collection  →</Text>
            </SurfaceCard>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onNavigate("tasks")} style={styles.featurePressable}>
            <SurfaceCard accent={colors.violet} style={styles.featureCard}>
              <View style={[styles.featureIcon, { backgroundColor: colors.violetSoft }]}><Text style={[styles.featureGlyph, { color: colors.violet }]}>✓</Text></View>
              <Text style={styles.featureTitle}>Quick tasks</Text>
              <Text style={styles.featureMetric}>Today & upcoming</Text>
              <Text style={styles.featureDescription}>Keep the next few actions visible.</Text>
              <Text style={styles.featureLink}>Open tasks  →</Text>
            </SurfaceCard>
          </Pressable>
        </View>

        <Pressable accessibilityRole="button" onPress={() => onNavigate("yearReview")} style={styles.reviewEntry}>
          <View style={styles.reviewCopy}>
            <Text style={styles.reviewEyebrow}>LOOK BACK</Text>
            <Text style={styles.reviewTitle}>Your year in review</Text>
            <Text style={styles.reviewDescription}>See the progress you recorded across MyLife.</Text>
          </View>
          <Text style={styles.reviewArrow}>→</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => onNavigate("milestones")} style={styles.reviewEntry}>
          <View style={styles.reviewCopy}>
            <Text style={styles.reviewEyebrow}>LONGER-TERM DIRECTION</Text>
            <Text style={styles.reviewTitle}>Personal milestones</Text>
            <Text style={styles.reviewDescription}>Keep meaningful goals, progress and target dates in view.</Text>
          </View>
          <Text style={styles.reviewArrow}>→</Text>
        </Pressable>

        <View style={styles.sectionHeading}>
          <SectionHeading title="On your mind" />
          <Pressable accessibilityRole="button" accessibilityLabel="See all captures" hitSlop={8} onPress={() => onNavigate("capture")}><Text style={styles.seeAll}>See all</Text></Pressable>
        </View>
        <SurfaceCard style={styles.inboxCard}>
          {inbox.length ? inbox.map((item, index) => (
            <View key={item.id} style={[styles.captureRow, index > 0 && styles.captureRowBorder]}>
              <View style={styles.captureDot} />
              <View style={styles.captureBody}>
                <Text numberOfLines={2} style={styles.captureText}>{item.content}</Text>
                <Text style={styles.captureMeta}>{item.type === "bookNote" ? "BOOK NOTE" : item.type.toUpperCase()} · {new Date(item.captured_at).toLocaleDateString()}</Text>
              </View>
            </View>
          )) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>A clear mind starts here.</Text>
              <Text style={styles.emptyCopy}>Capture a thought, idea or quote whenever inspiration strikes.</Text>
              <Pressable onPress={() => onNavigate("capture")} style={styles.emptyAction}><Text style={styles.emptyActionText}>Capture something  +</Text></Pressable>
            </View>
          )}
        </SurfaceCard>
        <Text style={styles.footerNote}>Your life. Your pace. Your data stays yours.</Text>
      </ScrollView>
      <BottomTabBar selected="home" onSelect={onNavigate} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 22, paddingBottom: 26 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 22 },
  date: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.6 },
  greeting: { color: colors.ink, fontSize: 30, fontWeight: "800", letterSpacing: -0.8, marginTop: 6 },
  subheading: { color: colors.textMuted, fontSize: 13, marginTop: 3 },
  avatar: { width: 42, height: 42, borderRadius: 15, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.white, fontSize: 17, fontWeight: "800" },
  hero: { backgroundColor: colors.ink, borderRadius: 26, padding: 21, overflow: "hidden", marginBottom: 25 },
  heroGlow: { position: "absolute", width: 190, height: 190, borderRadius: 95, backgroundColor: colors.violet, opacity: 0.28, right: -75, top: -90 },
  heroEyebrow: { color: "#C9C4F7", fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  heroTitle: { color: colors.white, fontSize: 24, lineHeight: 29, fontWeight: "800", maxWidth: 270, marginTop: 9 },
  heroCopy: { color: "#C7C8D9", fontSize: 12, lineHeight: 18, maxWidth: 270, marginTop: 6 },
  heroStats: { flexDirection: "row", alignItems: "center", gap: 22, marginTop: 21 },
  heroNumber: { color: colors.white, fontSize: 23, fontWeight: "800" },
  heroLabel: { color: "#B9BAD0", fontSize: 8, fontWeight: "700", letterSpacing: 1, marginTop: 3 },
  heroSeparator: { width: 1, height: 34, backgroundColor: "#555873" },
  progressColumn: { flex: 1 },
  progressTrack: { height: 5, borderRadius: 5, backgroundColor: "#4A4D68", overflow: "hidden", marginTop: 15 },
  progressFill: { height: 5, borderRadius: 5, backgroundColor: colors.coral },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12, marginTop: 2 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  sectionHint: { color: colors.textMuted, fontSize: 10 },
  featureGrid: { flexDirection: "row", flexWrap: "wrap", gap: 11, marginBottom: 24 },
  featurePressable: { width: "48%", flexGrow: 1 },
  featureCard: { minHeight: 190, padding: 13, borderRadius: radii.card },
  featureIcon: { width: 35, height: 35, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 13 },
  featureGlyph: { fontSize: 20, fontWeight: "700" },
  featureTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  featureMetric: { color: colors.inkSoft, fontSize: 12, fontWeight: "700", marginTop: 5 },
  featureStreak: { color: colors.emerald, fontSize: 10, fontWeight: "700", marginTop: 3 },
  featureDescription: { color: colors.textMuted, fontSize: 10, lineHeight: 14, marginTop: 5, minHeight: 28 },
  featureLink: { color: colors.violet, fontSize: 10, fontWeight: "800", marginTop: 9 },
  seeAll: { color: colors.violet, fontSize: 11, fontWeight: "800" },
  inboxCard: { paddingVertical: 4, paddingHorizontal: 15 },
  captureRow: { flexDirection: "row", gap: 11, paddingVertical: 13 },
  captureRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  captureDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.coral, marginTop: 5 },
  captureBody: { flex: 1 },
  captureText: { color: colors.inkSoft, fontSize: 12, lineHeight: 17, fontWeight: "600" },
  captureMeta: { color: colors.textMuted, fontSize: 8, fontWeight: "700", letterSpacing: 0.7, marginTop: 5 },
  emptyState: { paddingVertical: 17, alignItems: "flex-start" },
  emptyTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  emptyCopy: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  emptyAction: { backgroundColor: colors.violetSoft, paddingHorizontal: 13, paddingVertical: 10, borderRadius: radii.control, marginTop: 12 },
  emptyActionText: { color: colors.violet, fontSize: 11, fontWeight: "800" },
  footerNote: { color: colors.textMuted, fontSize: 9, textAlign: "center", marginTop: 23 },
  reviewEntry: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, marginTop: 4 },
  reviewCopy: { flex: 1, gap: 4 },
  reviewEyebrow: { color: colors.violet, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  reviewTitle: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  reviewDescription: { color: colors.textMuted, fontSize: 11 },
  reviewArrow: { color: colors.violet, fontSize: 23, paddingHorizontal: 8 },
  error: { color: colors.danger, fontSize: 11, marginBottom: 10 },
  loader: { marginBottom: 15 }
});
