import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { AppTab } from "../components/BottomTabBar";
import { AppText } from "../components/AppText";
import { useTheme } from "../design/theme";
import { useHaptics } from "../design/useHaptics";
import type { ThemeColors } from "../design/tokens";

type Props = { onNavigate: (tab: AppTab) => void };

const sections: { title: string; description: string; tab: AppTab; icon: keyof typeof Ionicons.glyphMap }[] = [
  { title: "Reading", description: "Books, reading sessions and journal", tab: "reading", icon: "book-outline" },
  { title: "Expenses", description: "Income, spending, budgets and exports", tab: "expenses", icon: "wallet-outline" },
  { title: "Quick Tasks", description: "Small tasks and due dates", tab: "tasks", icon: "checkbox-outline" },
  { title: "Random Wisdom", description: "Quotes, Thirukkural and lessons", tab: "wisdom", icon: "sparkles-outline" },
  { title: "Personal Milestones", description: "Longer-term goals and progress", tab: "milestones", icon: "flag-outline" },
  { title: "Year in Review", description: "A recap of your recorded activity", tab: "yearReview", icon: "calendar-outline" }
];

export function MoreScreen({ onNavigate }: Props) {
  const { colors, radii, spacing } = useTheme();
  const haptics = useHaptics();
  const styles = useMemo(() => createStyles(colors, radii.card), [colors, radii.card]);

  const row = (label: string, description: string, tab: AppTab, icon: keyof typeof Ionicons.glyphMap) => (
    <Pressable
      key={tab}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.selection();
        onNavigate(tab);
      }}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Ionicons name={icon} size={20} color={colors.violet} />
      </View>
      <View style={styles.copy}>
        <AppText variant="callout" weight="800">
          {label}
        </AppText>
        <AppText variant="caption" tone="muted">
          {description}
        </AppText>
      </View>
      <AppText variant="title" tone="muted">
        ›
      </AppText>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: spacing.page }]}>
        <AppText variant="eyebrow" tone="violet">
          YOUR SPACE
        </AppText>
        <AppText variant="display">More</AppText>
        <AppText variant="callout" tone="muted" style={{ marginBottom: 14 }}>
          Your other tools, kept one tap away.
        </AppText>
        <View style={styles.list}>
          {sections.map(item => row(item.title, item.description, item.tab, item.icon))}
          {row("Backup & restore", "Encrypted local export and recovery", "backup", "cloud-upload-outline")}
          {row("Export & import", "Portable JSON for moving data between devices", "dataPortability", "swap-horizontal-outline")}
          {__DEV__ ? (
            <>
              {row("SQLite snapshot test", "Developer-only WAL backup validation", "backupPoc", "server-outline")}
              {row("Crypto POC", "Argon2id and Secretstream fixtures", "cryptoPoc", "key-outline")}
            </>
          ) : null}
        </View>
        <AppText variant="caption" tone="muted" style={{ textAlign: "center", marginTop: 18 }}>
          MyLife keeps your data on this device.
        </AppText>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, cardRadius: number) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas },
    content: { paddingTop: 20, paddingBottom: 36, gap: 10 },
    list: {
      backgroundColor: colors.surface,
      borderRadius: cardRadius,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden"
    },
    item: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 15,
      gap: 12,
      minHeight: 64,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border
    },
    pressed: { backgroundColor: colors.surfaceMuted },
    icon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: colors.violetSoft,
      alignItems: "center",
      justifyContent: "center"
    },
    copy: { flex: 1, gap: 3 }
  });
}
