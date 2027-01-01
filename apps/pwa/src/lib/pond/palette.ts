import type { PondPhase, PondSeason, PondWeather } from "@/lib/pond/scene";

export interface PondPalette {
  skyTop: string;
  skyBottom: string;
  bank: string;
  bankDark: string;
  waterDeep: string;
  waterMid: string;
  waterLight: string;
  plant: string;
  stone: string;
  reed: string;
  light: number;
}

const PHASE_PALETTE: Record<PondPhase, PondPalette> = {
  dawn: {
    skyTop: "#8ea4b0", skyBottom: "#e2c2a0", bank: "#6a6d58", bankDark: "#4a4d3c",
    waterDeep: "#1d3d3c", waterMid: "#2f5c56", waterLight: "#6f8f7e",
    plant: "#5d7460", stone: "#8b8680", reed: "#7a6d52", light: 0.72
  },
  day: {
    skyTop: "#8aa0ad", skyBottom: "#c9c6b8", bank: "#5f6758", bankDark: "#41483c",
    waterDeep: "#1a3a38", waterMid: "#2c5550", waterLight: "#6d8b78",
    plant: "#58725a", stone: "#8a8580", reed: "#6f684c", light: 1
  },
  dusk: {
    skyTop: "#6d7388", skyBottom: "#d09a78", bank: "#4f5348", bankDark: "#34382f",
    waterDeep: "#163033", waterMid: "#27484a", waterLight: "#5d7468",
    plant: "#455848", stone: "#746f6a", reed: "#5c5644", light: 0.62
  },
  night: {
    skyTop: "#101826", skyBottom: "#243044", bank: "#2a322c", bankDark: "#1b211d",
    waterDeep: "#0b171c", waterMid: "#13262c", waterLight: "#2a4548",
    plant: "#24342c", stone: "#4a4a48", reed: "#3a3830", light: 0.34
  }
};

function shadeForWeather(palette: PondPalette, weather: PondWeather): PondPalette {
  if (weather === "clear") return palette;
  if (weather === "cloud") {
    return { ...palette, skyTop: mix(palette.skyTop, "#7d868c", 0.35), skyBottom: mix(palette.skyBottom, "#9aa0a2", 0.28), light: palette.light * 0.86 };
  }
  if (weather === "rain") {
    return { ...palette, skyTop: mix(palette.skyTop, "#5d676e", 0.45), skyBottom: mix(palette.skyBottom, "#6f777a", 0.4), waterLight: mix(palette.waterLight, "#4d6460", 0.3), light: palette.light * 0.74 };
  }
  return { ...palette, skyTop: mix(palette.skyTop, "#c5ced4", 0.4), skyBottom: mix(palette.skyBottom, "#d7dde0", 0.45), bank: mix(palette.bank, "#c8cdd0", 0.28), light: Math.min(1, palette.light * 1.05) };
}

function shadeForSeason(palette: PondPalette, season: PondSeason): PondPalette {
  if (season === "winter") return { ...palette, plant: mix(palette.plant, "#6d7368", 0.45), reed: mix(palette.reed, "#8a8474", 0.35), waterMid: mix(palette.waterMid, "#2a4548", 0.2) };
  if (season === "autumn") return { ...palette, plant: mix(palette.plant, "#8a6a3e", 0.28), bank: mix(palette.bank, "#6d5a3e", 0.18) };
  if (season === "spring") return { ...palette, plant: mix(palette.plant, "#6f8b62", 0.22) };
  return palette;
}

export function pondPalette(phase: PondPhase, weather: PondWeather, season: PondSeason): PondPalette {
  return shadeForSeason(shadeForWeather(PHASE_PALETTE[phase], weather), season);
}

function mix(from: string, to: string, amount: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const channel = (index: number) => Math.round(a[index] + (b[index] - a[index]) * amount);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

function hexToRgb(value: string): [number, number, number] {
  const rgb = value.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const hex = value.replace("#", "");
  return [Number.parseInt(hex.slice(0, 2), 16), Number.parseInt(hex.slice(2, 4), 16), Number.parseInt(hex.slice(4, 6), 16)];
}

export function cssRgb01(value: string): [number, number, number] {
  const [r, g, b] = hexToRgb(value);
  return [r / 255, g / 255, b / 255];
}
