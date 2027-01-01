export type PondWeather = "clear" | "cloud" | "rain" | "snow";
export type PondPhase = "dawn" | "day" | "dusk" | "night";
export type PondSeason = "spring" | "summer" | "autumn" | "winter";

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const CLOUD_CODES = new Set([1, 2, 3, 45, 48]);

const WEATHER_COPY: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Dense drizzle",
  56: "Freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Rain showers",
  81: "Rain showers",
  82: "Heavy showers",
  85: "Snow showers",
  86: "Snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm",
  97: "Thunderstorm",
  99: "Thunderstorm"
};

export const POND_PHASE_LABELS: Record<PondPhase, string> = {
  dawn: "A quiet morning",
  day: "A little moment of calm",
  dusk: "Evening by the pond",
  night: "A peaceful night"
};

export function phaseForHour(hour: number): PondPhase {
  if (hour < 7) return "dawn";
  if (hour < 17) return "day";
  if (hour < 20) return "dusk";
  return "night";
}

export function phaseForSun(nowMs: number, sunriseMs: number, sunsetMs: number): PondPhase {
  if (!Number.isFinite(sunriseMs) || !Number.isFinite(sunsetMs) || sunsetMs <= sunriseMs) {
    return phaseForHour(new Date(nowMs).getHours());
  }
  const dawnStart = sunriseMs - 50 * 60_000;
  const dayStart = sunriseMs + 70 * 60_000;
  const duskStart = sunsetMs - 70 * 60_000;
  const nightStart = sunsetMs + 50 * 60_000;
  if (nowMs >= dawnStart && nowMs < dayStart) return "dawn";
  if (nowMs >= dayStart && nowMs < duskStart) return "day";
  if (nowMs >= duskStart && nowMs < nightStart) return "dusk";
  return "night";
}

export function seasonForMonth(month: number, latitude: number): PondSeason {
  const northern = latitude >= 0;
  const shifted = northern ? month : (month + 6) % 12;
  if (shifted >= 2 && shifted <= 4) return "spring";
  if (shifted >= 5 && shifted <= 7) return "summer";
  if (shifted >= 8 && shifted <= 10) return "autumn";
  return "winter";
}

export function weatherForCode(code: number): PondWeather {
  if (RAIN_CODES.has(code)) return "rain";
  if (SNOW_CODES.has(code)) return "snow";
  if (CLOUD_CODES.has(code)) return "cloud";
  return "clear";
}

export function conditionForCode(code: number): string {
  return WEATHER_COPY[code] ?? "Local conditions";
}

export function hourInTimeZone(date: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "numeric", hourCycle: "h23" })
    .formatToParts(date)
    .find(part => part.type === "hour")?.value;
  const parsed = Number(hour);
  return Number.isFinite(parsed) ? parsed : date.getHours();
}

export function monthInTimeZone(date: Date, timeZone: string): number {
  const month = new Intl.DateTimeFormat("en-GB", { timeZone, month: "numeric" })
    .formatToParts(date)
    .find(part => part.type === "month")?.value;
  const parsed = Number(month);
  return Number.isFinite(parsed) ? parsed - 1 : date.getMonth();
}

export function weatherCaption(condition: string, placeName: string, temperatureC: number | null): string {
  const place = placeName.trim() || "your area";
  const temp = temperatureC === null || !Number.isFinite(temperatureC) ? "" : ` · ${Math.round(temperatureC)}°`;
  return `${condition} in ${place}${temp}`;
}
