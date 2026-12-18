import { View } from "react-native";
import { AppText } from "./AppText";

type SectionHeadingProps = {
  title: string;
  detail?: string;
};

export function SectionHeading({ title, detail }: SectionHeadingProps) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
      <AppText accessibilityRole="header" variant="headline" style={{ flexShrink: 1 }}>
        {title}
      </AppText>
      {detail ? (
        <AppText variant="caption" tone="muted" style={{ flexShrink: 1, textAlign: "right" }}>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}
