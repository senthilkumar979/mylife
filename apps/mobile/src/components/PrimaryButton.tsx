import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from "react-native";
import { useTheme } from "../design/theme";
import { AppText } from "./AppText";

type Props = PressableProps & {
  label: string;
  loading?: boolean;
  variant?: "primary" | "secondary" | "danger";
};

export function PrimaryButton({ label, loading, variant = "primary", disabled, style, ...rest }: Props) {
  const { colors, radii } = useTheme();
  const backgroundColor =
    variant === "secondary" ? colors.surface : variant === "danger" ? colors.danger : colors.violet;
  const textTone = variant === "secondary" ? "default" : "onHero";
  const borderColor = variant === "secondary" ? colors.border : backgroundColor;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor,
          borderColor,
          borderRadius: radii.control,
          opacity: disabled || loading ? 0.55 : pressed ? 0.88 : 1
        },
        typeof style === "function" ? style({ pressed }) : style
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={variant === "secondary" ? colors.violet : colors.white} /> : <AppText variant="callout" tone={textTone} weight="800">{label}</AppText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1
  }
});
