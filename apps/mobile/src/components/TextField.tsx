import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { useTheme } from "../design/theme";
import { AppText } from "./AppText";

type Props = TextInputProps & {
  label: string;
  error?: string | null;
};

export function TextField({ label, error, style, ...rest }: Props) {
  const { colors, radii, spacing } = useTheme();

  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" tone="muted">{label}</AppText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        allowFontScaling
        maxFontSizeMultiplier={1.4}
        style={[
          styles.input,
          {
            color: colors.text,
            borderColor: error ? colors.danger : colors.border,
            backgroundColor: colors.surface,
            borderRadius: radii.control
          },
          style
        ]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15
  }
});
