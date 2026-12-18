import { useMemo } from "react";
import { useTheme, type ThemeValue } from "./theme";

export function useThemedStyles<T>(factory: (theme: ThemeValue) => T): T {
  const theme = useTheme();
  return useMemo(() => factory(theme), [theme, factory]);
}
