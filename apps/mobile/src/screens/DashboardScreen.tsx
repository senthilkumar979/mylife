import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import Ionicons from "@expo/vector-icons/Ionicons";
import { listQuickCaptures, listRoutines, getRoutineDailyProgress, getRoutineStreakStats, type QuickCapture, type Routine } from "../database/repository";
import { BottomTabBar, type AppTab } from "../components/BottomTabBar";
import { SurfaceCard } from "../components/SurfaceCard";
import { SectionHeading } from "../components/SectionHeading";
import { TodayFocusSection } from "../components/TodayFocusSection";
import { AppText } from "../components/AppText";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii as radiiTokens, spacing as spacingTokens } from "../design/tokens";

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
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [inbox, setInbox] = useState<QuickCapture[]>([]);
  const [inboxCount, setInboxCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [routineRows, captureRows] = await Promise.all([listRoutines(db), listQuickCaptures(db, "inbox")]);
      const today = localDateKey();
      const progressRows = await Promise.all(routineRows.map(routine => getRoutineDailyProgress(db, routine.id, today)));
      setRoutines(routineRows);
      setCompletedCount(progressRows.filter(item => item.isComplete).length);
      const streakRows = await Promise.all(routineRows.map(routine => getRoutineStreakStats(db, routine.id, today)));
      setBestStreak(streakRows.reduce((best, item) => Math.max(best, item.bestStreak), 0));
      setInboxCount(captureRows.length);
      setInbox(captureRows.slice(0, 3));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your overview.");
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const total = routines.length;
  const percent = total ? Math.round((completedCount / total) * 100) : 0;

  const feature = (
    tab: AppTab,
    title: string,
    metric: string,
    description: string,
    accent: string,
    soft: string,
    icon: keyof typeof Ionicons.glyphMap,
    extra?: string,
    label?: string
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? `${title}. ${metric}`}
      onPress={() => onNavigate(tab)}
      style={styles.featurePressable}
    >
      <SurfaceCard accent={accent} style={styles.featureCard}>
        <View style={[styles.featureIcon, { backgroundColor: soft }]}>
          <Ionicons name={icon} size={20} color={accent} />
        </View>
        <AppText variant="callout" weight="800">
          {title}
        </AppText>
        <AppText variant="caption" weight="700" style={{ marginTop: 5, color: colors.inkSoft }}>
          {metric}
        </AppText>
        {extra ? (
          <AppText variant="caption" tone="emerald" weight="700" style={{ marginTop: 3 }}>
            {extra}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted" style={{ marginTop: 5, minHeight: 28 }}>
          {description}
        </AppText>
        <AppText variant="caption" tone="violet" weight="800" style={{ marginTop: 9 }}>
          Open →
        </AppText>
      </SurfaceCard>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <AppText variant="eyebrow" tone="violet">
              {dateLabel().toUpperCase()}
            </AppText>
            <AppText variant="display" style={{ marginTop: 6 }}>
              {greeting()}.
            </AppText>
            <AppText variant="callout" tone="muted" style={{ marginTop: 3 }}>
              A little progress adds up.
            </AppText>
          </View>
          <View style={styles.avatar}>
            <AppText variant="headline" tone="onHero">
              M
            </AppText>
          </View>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroGlow} />
          <AppText variant="eyebrow" tone="onHeroMuted">
            YOUR DAY, IN FOCUS
          </AppText>
          <AppText variant="title" tone="onHero" style={{ maxWidth: 270, marginTop: 9 }}>
            {loading ? "Make room for what matters." : total === 0 ? "Start with one small routine." : completedCount === total ? "You showed up for today." : completedCount > 0 ? "Good progress. Keep your rhythm." : "Make room for what matters."}
          </AppText>
          <AppText variant="callout" tone="onHeroMuted" style={{ maxWidth: 270, marginTop: 6 }}>
            {loading ? "Show up for the small things. The bigger picture follows." : total === 0 ? "Add a routine to build a rhythm you can return to." : completedCount === total ? "All active routines have reached their daily target. Take a moment to recognise that." : `${total - completedCount} of your ${total} active routines still need attention today.`}
          </AppText>
          <View style={styles.heroStats}>
            <View>
              <AppText variant="title" tone="onHero">
                {loading ? "—" : `${completedCount}/${total}`}
              </AppText>
              <AppText variant="eyebrow" tone="onHeroMuted">
                ROUTINES COMPLETE
              </AppText>
            </View>
            <View style={styles.heroSeparator} />
            <View style={{ flex: 1 }}>
              <AppText variant="title" tone="onHero">
                {loading ? "—" : `${percent}%`}
              </AppText>
              <AppText variant="eyebrow" tone="onHeroMuted">
                {total === 0 && !loading ? "GET STARTED" : "DAILY PROGRESS"}
              </AppText>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${percent}%` }]} />
          </View>
        </View>

        {error ? (
          <AppText variant="caption" tone="danger" style={{ marginBottom: 10 }}>
            {error}
          </AppText>
        ) : null}
        {loading ? <ActivityIndicator style={{ marginBottom: 15 }} color={colors.violet} /> : null}
        {!loading && !error ? <TodayFocusSection db={db} onOpenTasks={() => onNavigate("tasks")} /> : null}

        <SectionHeading title="Your space" detail="Pick up where you left off" />
        <View style={styles.featureGrid}>
          {feature("routines", "Routines", loading ? "—" : `${total} active`, "Build a rhythm that lasts.", colors.emerald, colors.emeraldSoft, "time-outline", loading ? undefined : `Personal best · ${bestStreak} days`)}
          {feature("capture", "Quick capture", loading ? "—" : `${inboxCount} waiting`, "Keep ideas from slipping away.", colors.violet, colors.violetSoft, "add-circle-outline")}
          {feature("reading", "Reading", "Personal library", "Track pages and keep ideas from books.", colors.coral, colors.coralSoft, "book-outline")}
          {feature("expenses", "Expenses", "Income & spending", "Keep a simple record of your money.", colors.emerald, colors.emeraldSoft, "wallet-outline")}
          {feature("wisdom", "Random Wisdom", "Your saved words", "Return to quotes and lessons that matter.", colors.amber, colors.amberSoft, "sparkles-outline")}
          {feature("tasks", "Quick tasks", "Today & upcoming", "Keep the next few actions visible.", colors.violet, colors.violetSoft, "checkbox-outline")}
        </View>

        <Pressable accessibilityRole="button" onPress={() => onNavigate("yearReview")} style={styles.reviewEntry}>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="eyebrow" tone="violet">
              LOOK BACK
            </AppText>
            <AppText variant="callout" weight="800">
              Your year in review
            </AppText>
            <AppText variant="caption" tone="muted">
              See the progress you recorded across MyLife.
            </AppText>
          </View>
          <AppText variant="title" tone="violet">
            →
          </AppText>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => onNavigate("milestones")} style={styles.reviewEntry}>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="eyebrow" tone="violet">
              LONGER-TERM DIRECTION
            </AppText>
            <AppText variant="callout" weight="800">
              Personal milestones
            </AppText>
            <AppText variant="caption" tone="muted">
              Keep meaningful goals, progress and target dates in view.
            </AppText>
          </View>
          <AppText variant="title" tone="violet">
            →
          </AppText>
        </Pressable>

        <View style={styles.sectionHeading}>
          <SectionHeading title="On your mind" />
          <Pressable accessibilityRole="button" accessibilityLabel="See all captures" hitSlop={8} onPress={() => onNavigate("capture")}>
            <AppText variant="caption" tone="violet" weight="800">
              See all
            </AppText>
          </Pressable>
        </View>
        <SurfaceCard style={styles.inboxCard}>
          {inbox.length ? (
            inbox.map((item, index) => (
              <View key={item.id} style={[styles.captureRow, index > 0 && styles.captureRowBorder]}>
                <View style={styles.captureDot} />
                <View style={{ flex: 1 }}>
                  <AppText variant="callout" numberOfLines={2} style={{ color: colors.inkSoft }}>
                    {item.content}
                  </AppText>
                  <AppText variant="caption" tone="muted" style={{ marginTop: 5 }}>
                    {item.type === "bookNote" ? "BOOK NOTE" : item.type.toUpperCase()} · {new Date(item.captured_at).toLocaleDateString()}
                  </AppText>
                </View>
              </View>
            ))
          ) : (
            <View style={{ paddingVertical: 17 }}>
              <AppText variant="callout" weight="800">
                A clear mind starts here.
              </AppText>
              <AppText variant="caption" tone="muted" style={{ marginTop: 5 }}>
                Capture a thought, idea or quote whenever inspiration strikes.
              </AppText>
              <Pressable onPress={() => onNavigate("capture")} style={styles.emptyAction} accessibilityRole="button">
                <AppText variant="caption" tone="violet" weight="800">
                  Capture something  +
                </AppText>
              </Pressable>
            </View>
          )}
        </SurfaceCard>
        <AppText variant="caption" tone="muted" style={{ textAlign: "center", marginTop: 23 }}>
          Your life. Your pace. Your data stays yours.
        </AppText>
      </ScrollView>
      <BottomTabBar selected="home" onSelect={onNavigate} />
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
    content: { paddingHorizontal: spacing.page, paddingTop: 18, paddingBottom: 30 },
    header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 18, gap: 12 },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 15,
      backgroundColor: colors.brand,
      alignItems: "center",
      justifyContent: "center"
    },
    hero: {
      backgroundColor: colors.hero,
      borderRadius: radii.card + 4,
      padding: 20,
      overflow: "hidden",
      marginBottom: 22
    },
    heroGlow: {
      position: "absolute",
      width: 190,
      height: 190,
      borderRadius: 95,
      backgroundColor: colors.violet,
      opacity: 0.28,
      right: -75,
      top: -90
    },
    heroStats: { flexDirection: "row", alignItems: "center", gap: 22, marginTop: 18 },
    heroSeparator: { width: 1, height: 34, backgroundColor: colors.heroDivider },
    progressTrack: {
      height: 5,
      borderRadius: 5,
      backgroundColor: colors.heroTrack,
      overflow: "hidden",
      marginTop: 15
    },
    progressFill: { height: 5, borderRadius: 5, backgroundColor: colors.coral },
    sectionHeading: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "baseline",
      marginBottom: 12,
      marginTop: 2
    },
    featureGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 22 },
    featurePressable: { width: "47%", flexGrow: 1 },
    featureCard: { minHeight: 166, padding: 14, borderRadius: radii.card - 2 },
    featureIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 10
    },
    inboxCard: { paddingVertical: 4, paddingHorizontal: 15 },
    captureRow: { flexDirection: "row", gap: 11, paddingVertical: 13 },
    captureRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    captureDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.coral, marginTop: 5 },
    emptyAction: {
      backgroundColor: colors.violetSoft,
      paddingHorizontal: 13,
      paddingVertical: 12,
      borderRadius: radii.control,
      marginTop: 12,
      minHeight: 44,
      justifyContent: "center"
    },
    reviewEntry: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.card - 4,
      padding: 15,
      marginTop: 6,
      minHeight: 76
    }
  });
}
