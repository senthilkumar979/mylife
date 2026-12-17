import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing } from "../design/tokens";
import type { AppTab } from "../components/BottomTabBar";

type Props = { onNavigate: (tab: AppTab) => void };
const sections: { title: string; description: string; tab: AppTab; glyph: string }[] = [
  { title: "Reading", description: "Books, reading sessions and journal", tab: "reading", glyph: "▤" },
  { title: "Expenses", description: "Income, spending, budgets and exports", tab: "expenses", glyph: "€" },
  { title: "Quick Tasks", description: "Small tasks and due dates", tab: "tasks", glyph: "✓" },
  { title: "Random Wisdom", description: "Quotes, Thirukkural and lessons", tab: "wisdom", glyph: "✦" },
  { title: "Personal Milestones", description: "Longer-term goals and progress", tab: "milestones", glyph: "◎" },
  { title: "Year in Review", description: "A recap of your recorded activity", tab: "yearReview", glyph: "▦" }
];

export function MoreScreen({ onNavigate }: Props) {
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>YOUR SPACE</Text>
        <Text style={styles.title}>More</Text>
        <Text style={styles.subtitle}>Your other tools, kept one tap away.</Text>
        <View style={styles.list}>
          {sections.map(item => (
            <Pressable key={item.tab} accessibilityRole="button" onPress={() => onNavigate(item.tab)} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              <View style={styles.icon}><Text style={styles.glyph}>{item.glyph}</Text></View>
              <View style={styles.copy}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.description}>{item.description}</Text>
              </View>
              <Text style={styles.arrow}>›</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Open backup and restore" onPress={() => onNavigate("backup")} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <View style={styles.icon}><Text style={styles.glyph}>⇪</Text></View>
            <View style={styles.copy}>
              <Text style={styles.itemTitle}>Backup & restore</Text>
              <Text style={styles.description}>Encrypted local export and recovery</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
          {__DEV__ ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Open SQLite snapshot proof of concept" onPress={() => onNavigate("backupPoc")} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
                <View style={styles.icon}><Text style={styles.glyph}>DB</Text></View>
                <View style={styles.copy}>
                  <Text style={styles.itemTitle}>SQLite snapshot test</Text>
                  <Text style={styles.description}>Developer-only WAL backup validation</Text>
                </View>
                <Text style={styles.arrow}>›</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Open crypto proof of concept" onPress={() => onNavigate("cryptoPoc")} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
                <View style={styles.icon}><Text style={styles.glyph}>⌘</Text></View>
                <View style={styles.copy}>
                  <Text style={styles.itemTitle}>Crypto POC</Text>
                  <Text style={styles.description}>Argon2id and Secretstream fixtures</Text>
                </View>
                <Text style={styles.arrow}>›</Text>
              </Pressable>
            </>
          ) : null}
        </View>
        <Text style={styles.footer}>MyLife keeps your data on this device.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 25, paddingBottom: 28, gap: 8 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.6 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginTop: 3 },
  subtitle: { color: colors.textMuted, fontSize: 12, marginBottom: 14 },
  list: { backgroundColor: colors.white, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  item: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 15, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { backgroundColor: colors.surfaceMuted },
  icon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.violetSoft, alignItems: "center", justifyContent: "center" },
  glyph: { color: colors.violet, fontSize: 19, fontWeight: "800" },
  copy: { flex: 1, gap: 3 },
  itemTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  description: { color: colors.textMuted, fontSize: 10 },
  arrow: { color: colors.textMuted, fontSize: 23, paddingHorizontal: 3 },
  footer: { color: colors.textMuted, fontSize: 9, textAlign: "center", marginTop: 18 }
});
