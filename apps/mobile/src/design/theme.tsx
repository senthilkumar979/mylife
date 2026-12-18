import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import {
  colorsForScheme,
  radii,
  spacing,
  type,
  type ColorSchemeName,
  type ThemeColors
} from "./tokens";

export interface ThemeValue {
  scheme: ColorSchemeName;
  colors: ThemeColors;
  radii: typeof radii;
  spacing: typeof spacing;
  type: typeof type;
  reduceMotion: boolean;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const scheme: ColorSchemeName = systemScheme === "dark" ? "dark" : "light";
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) setReduceMotion(value);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const value = useMemo<ThemeValue>(
    () => ({
      scheme,
      colors: colorsForScheme(scheme),
      radii,
      spacing,
      type,
      reduceMotion
    }),
    [scheme, reduceMotion]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used within ThemeProvider");
  return value;
}
