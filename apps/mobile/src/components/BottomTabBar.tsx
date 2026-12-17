import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radii } from "../design/tokens";

export type AppTab = "home" | "routines" | "capture" | "reading" | "expenses" | "tasks" | "wisdom" | "yearReview" | "milestones";

type Props = {
  selected: AppTab;
  onSelect: (tab: AppTab) => void;
};

const tabs: { id: AppTab; label: string; glyph: string }[] = [
  { id: "home", label: "Today", glyph: "⌂" },
  { id: "routines", label: "Routines", glyph: "◷" },
  { id: "capture", label: "Capture", glyph: "+" },
  { id: "reading", label: "Reading", glyph: "▤" },
  { id: "expenses", label: "Expenses", glyph: "€" },
  { id: "tasks", label: "Tasks", glyph: "✓" },
  { id: "wisdom", label: "Wisdom", glyph: "✦" }
];

export function BottomTabBar({ selected, onSelect }: Props) {
  return (
    <View accessibilityRole="tablist" style={styles.container}>
      {tabs.map(tab => {
        const active = selected === tab.id;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => onSelect(tab.id)}
            style={styles.tab}
          >
            <View style={[styles.glyphWrap, active && styles.glyphWrapActive]}>
              <Text style={[styles.glyph, active && styles.glyphActive]}>{tab.glyph}</Text>
            </View>
            <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 9,
    paddingBottom: 5,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, minHeight: 48 },
  glyphWrap: { minWidth: 48, height: 28, borderRadius: radii.pill, alignItems: "center", justifyContent: "center" },
  glyphWrapActive: { backgroundColor: colors.violetSoft },
  glyph: { color: colors.textMuted, fontSize: 21, lineHeight: 25, fontWeight: "600" },
  glyphActive: { color: colors.violet },
  label: { color: colors.textMuted, fontSize: 10, fontWeight: "600" },
  labelActive: { color: colors.ink, fontWeight: "800" }
});
