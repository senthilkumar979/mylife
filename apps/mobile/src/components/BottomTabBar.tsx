import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "../design/theme";
import { useHaptics } from "../design/useHaptics";
import { AppText } from "./AppText";

export type AppTab =
  | "home"
  | "routines"
  | "capture"
  | "reading"
  | "expenses"
  | "tasks"
  | "wisdom"
  | "yearReview"
  | "milestones"
  | "more"
  | "backup"
  | "dataPortability"
  | "backupPoc"
  | "cryptoPoc";

type Props = {
  selected: AppTab;
  onSelect: (tab: AppTab) => void;
};

const tabs: { id: AppTab; label: string; icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap }[] = [
  { id: "home", label: "Today", icon: "home-outline", iconActive: "home" },
  { id: "routines", label: "Routines", icon: "time-outline", iconActive: "time" },
  { id: "capture", label: "Capture", icon: "add-circle-outline", iconActive: "add-circle" },
  { id: "more", label: "More", icon: "ellipsis-horizontal", iconActive: "ellipsis-horizontal" }
];

export function BottomTabBar({ selected, onSelect }: Props) {
  const { colors, radii } = useTheme();
  const haptics = useHaptics();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderTopColor: colors.border }
      ]}
    >
      {tabs.map(tab => {
        const active = selected === tab.id;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => {
              haptics.selection();
              onSelect(tab.id);
            }}
            style={styles.tab}
          >
            <View
              style={[
                styles.glyphWrap,
                { borderRadius: radii.pill },
                active ? { backgroundColor: colors.violetSoft } : null
              ]}
            >
              <Ionicons
                name={active ? tab.iconActive : tab.icon}
                size={22}
                color={active ? colors.violet : colors.textMuted}
              />
            </View>
            <AppText variant="caption" tone={active ? "default" : "muted"} weight={active ? "800" : "600"}>
              {tab.label}
            </AppText>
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
    borderTopWidth: StyleSheet.hairlineWidth
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, minHeight: 52 },
  glyphWrap: { minWidth: 48, minHeight: 32, alignItems: "center", justifyContent: "center" }
});
