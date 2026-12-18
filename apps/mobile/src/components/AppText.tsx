import { Text, type TextProps, type TextStyle } from "react-native";
import { useTheme } from "../design/theme";
import type { TypeRole } from "../design/tokens";

type Props = Omit<TextProps, "role"> & {
  variant?: TypeRole;
  tone?: "default" | "muted" | "accent" | "danger" | "onHero" | "onHeroMuted" | "emerald" | "violet";
  weight?: TextStyle["fontWeight"];
};

export function AppText({ variant = "body", tone = "default", weight, style, ...rest }: Props) {
  const { colors, type: typeScale } = useTheme();
  const toneColor =
    tone === "muted"
      ? colors.textMuted
      : tone === "accent"
        ? colors.violet
        : tone === "danger"
          ? colors.danger
          : tone === "onHero"
            ? colors.onHero
            : tone === "onHeroMuted"
              ? colors.onHeroMuted
              : tone === "emerald"
                ? colors.emerald
                : tone === "violet"
                  ? colors.violet
                  : colors.text;

  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={variant === "eyebrow" || variant === "caption" ? 1.35 : 1.6}
      style={[typeScale[variant], { color: toneColor }, weight ? { fontWeight: weight } : null, style]}
      {...rest}
    />
  );
}
