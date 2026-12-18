import type { PropsWithChildren } from "react";
import { View, type ViewStyle } from "react-native";
import { useTheme } from "../design/theme";

type SurfaceCardProps = PropsWithChildren<{
  style?: ViewStyle;
  accent?: string;
}>;

export function SurfaceCard({ children, style, accent }: SurfaceCardProps) {
  const { colors, radii, spacing } = useTheme();

  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radii.card,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.card,
          overflow: "hidden"
        },
        style
      ]}
    >
      {accent ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 3,
            backgroundColor: accent
          }}
        />
      ) : null}
      {children}
    </View>
  );
}
