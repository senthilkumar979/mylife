export type ColorSchemeName = "light" | "dark";

export interface ThemeColors {
  ink: string;
  inkSoft: string;
  canvas: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  coral: string;
  coralSoft: string;
  violet: string;
  violetSoft: string;
  emerald: string;
  emeraldSoft: string;
  amber: string;
  amberSoft: string;
  danger: string;
  white: string;
  hero: string;
  heroMuted: string;
  heroSubtle: string;
  heroDivider: string;
  heroTrack: string;
  onHero: string;
  onHeroMuted: string;
  overlay: string;
  /** Always-deep brand fill for avatars / solid CTAs that must stay indigo in both schemes. */
  brand: string;
  onBrand: string;
}

export const lightColors: ThemeColors = {
  ink: "#20233D",
  inkSoft: "#343957",
  canvas: "#F5F5FA",
  surface: "#FFFFFF",
  surfaceMuted: "#F0EFF8",
  text: "#20233D",
  textMuted: "#777A91",
  border: "#E8E8F0",
  coral: "#F16B73",
  coralSoft: "#FFF0F0",
  violet: "#8067E8",
  violetSoft: "#F0ECFF",
  emerald: "#29A889",
  emeraldSoft: "#E7F8F2",
  amber: "#E8A936",
  amberSoft: "#FFF5DF",
  danger: "#C74755",
  white: "#FFFFFF",
  hero: "#20233D",
  heroMuted: "#C9C4F7",
  heroSubtle: "#C7C8D9",
  heroDivider: "#555873",
  heroTrack: "#4A4D68",
  onHero: "#FFFFFF",
  onHeroMuted: "#B9BAD0",
  overlay: "rgba(32, 35, 61, 0.45)",
  brand: "#20233D",
  onBrand: "#FFFFFF"
};

export const darkColors: ThemeColors = {
  ink: "#F2F1FA",
  inkSoft: "#D2D1E3",
  canvas: "#12131F",
  surface: "#1C1E2E",
  surfaceMuted: "#26283A",
  text: "#F2F1FA",
  textMuted: "#9A9BB3",
  border: "#34364C",
  coral: "#F58A90",
  coralSoft: "#3A2428",
  violet: "#A594F5",
  violetSoft: "#2C2945",
  emerald: "#3CBC9A",
  emeraldSoft: "#1C332C",
  amber: "#EFB84A",
  amberSoft: "#3A3018",
  danger: "#E06A76",
  white: "#FFFFFF",
  hero: "#16182A",
  heroMuted: "#B7B0F0",
  heroSubtle: "#A8A9C0",
  heroDivider: "#3E415A",
  heroTrack: "#2F3248",
  onHero: "#FFFFFF",
  onHeroMuted: "#B9BAD0",
  overlay: "rgba(0, 0, 0, 0.55)",
  brand: "#20233D",
  onBrand: "#FFFFFF"
};

/** @deprecated Prefer useTheme().colors — light palette kept for non-themed callers during migration. */
export const colors = lightColors;

export const radii = {
  card: 22,
  control: 14,
  pill: 999
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  page: 22,
  section: 20,
  card: 16
} as const;

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "600" | "700" | "800";
  letterSpacing?: number;
}

export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -0.8 } satisfies TypeStyle,
  title: { fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.5 } satisfies TypeStyle,
  headline: { fontSize: 18, lineHeight: 24, fontWeight: "800", letterSpacing: -0.3 } satisfies TypeStyle,
  body: { fontSize: 15, lineHeight: 22, fontWeight: "400" } satisfies TypeStyle,
  callout: { fontSize: 13, lineHeight: 18, fontWeight: "600" } satisfies TypeStyle,
  caption: { fontSize: 11, lineHeight: 15, fontWeight: "600" } satisfies TypeStyle,
  eyebrow: { fontSize: 10, lineHeight: 13, fontWeight: "800", letterSpacing: 1.4 } satisfies TypeStyle
} as const;

export type TypeRole = keyof typeof type;

export function colorsForScheme(scheme: ColorSchemeName | null | undefined): ThemeColors {
  return scheme === "dark" ? darkColors : lightColors;
}
