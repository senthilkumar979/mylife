export type PondSky = "sunny" | "cloudy" | "breezy" | "drizzle" | "rainy" | "windy" | "storm" | "snowy" | "foggy";

export interface PondSkyLook {
  dim: number;
  cloud: number;
  rain: number;
  snow: number;
  wind: number;
  fog: number;
  speed: number;
}

const SKY_LOOK: Record<PondSky, PondSkyLook> = {
  sunny: { dim: 0, cloud: 0, rain: 0, snow: 0, wind: 0, fog: 0, speed: 1 },
  cloudy: { dim: 0.18, cloud: 1, rain: 0, snow: 0, wind: 0.15, fog: 0, speed: 0.9 },
  rainy: { dim: 0.25, cloud: 0.7, rain: 160, snow: 0, wind: 0.2, fog: 0, speed: 0.85 },
  breezy: { dim: 0, cloud: 0.25, rain: 0, snow: 0, wind: 0.4, fog: 0, speed: 1 },
  drizzle: { dim: 0.1, cloud: 0.7, rain: 40, snow: 0, wind: 0.12, fog: 0, speed: 0.95 },
  windy: { dim: 0.05, cloud: 0.5, rain: 0, snow: 0, wind: 1, fog: 0, speed: 1 },
  storm: { dim: 0.45, cloud: 1, rain: 320, snow: 0, wind: 0.85, fog: 0, speed: 0.65 },
  snowy: { dim: 0.12, cloud: 0.5, rain: 0, snow: 220, wind: 0.2, fog: 0.08, speed: 0.4 },
  foggy: { dim: 0.1, cloud: 0.3, rain: 0, snow: 0, wind: 0, fog: 1, speed: 0.7 }
};

const DRIZZLE_CODES = new Set([51, 53, 55, 56, 57]);
const RAIN_CODES = new Set([61, 63, 65, 66, 67, 80, 81, 82]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const STORM_CODES = new Set([95, 96, 97, 99]);
const FOG_CODES = new Set([45, 48]);

export function pondSkyLook(sky: PondSky): PondSkyLook {
  return SKY_LOOK[sky];
}

export function pondSkyForCode(code: number, windKmh: number): PondSky {
  if (STORM_CODES.has(code)) return "storm";
  if (SNOW_CODES.has(code)) return "snowy";
  if (DRIZZLE_CODES.has(code)) return "drizzle";
  if (RAIN_CODES.has(code)) return "rainy";
  if (FOG_CODES.has(code)) return "foggy";
  if (windKmh >= 28) return "windy";
  if (code === 3) return "cloudy";
  if (code === 1 || code === 2 || windKmh >= 14) return "breezy";
  return "sunny";
}

export function pondWeatherClass(sky: PondSky): "clear" | "cloud" | "rain" | "snow" {
  if (sky === "snowy") return "snow";
  if (sky === "drizzle" || sky === "rainy" || sky === "storm") return "rain";
  if (sky === "sunny") return "clear";
  return "cloud";
}
