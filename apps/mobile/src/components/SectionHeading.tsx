import { StyleSheet, Text, View } from "react-native";
import { colors } from "../design/tokens";

type SectionHeadingProps = {
  title: string;
  detail?: string;
};

export function SectionHeading({ title, detail }: SectionHeadingProps) {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12 },
  title: { color: colors.ink, fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  detail: { color: colors.textMuted, fontSize: 10, flexShrink: 1, textAlign: "right" }
});
