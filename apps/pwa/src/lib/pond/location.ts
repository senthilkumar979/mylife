import { pondSkyForCode, type PondSky } from "@/lib/pond/live/sky";
import { conditionForCode, weatherCaption, weatherForCode, type PondWeather } from "@/lib/pond/scene";

export interface PondPlace {
  latitude: number;
  longitude: number;
  name: string;
  timeZone: string;
  hasCoordinates: boolean;
}

export interface PondWeatherReading {
  weather: PondWeather;
  sky: PondSky;
  label: string;
  timeZone: string;
  sunriseMs: number;
  sunsetMs: number;
}

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function isUsableCoordinate(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return false;
  return !(latitude === 0 && longitude === 0);
}

function usablePlaceName(name: string): string {
  const value = name.trim();
  if (!value || /ocean|sea$/i.test(value)) return "your area";
  return value;
}

async function readJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Request failed");
  return response.json();
}

function readGeolocation(): Promise<GeolocationPosition | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      position => resolve(position),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 15 * 60_000 }
    );
  });
}

async function reversePlaceName(latitude: number, longitude: number): Promise<string> {
  try {
    const data = asRecord(await readJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`));
    return usablePlaceName(asString(data?.city) || asString(data?.locality) || asString(data?.principalSubdivision));
  } catch {
    return "your area";
  }
}

async function readIpPlace(): Promise<PondPlace | null> {
  try {
    const data = asRecord(await readJson("https://ipwho.is/"));
    if (!data || data.success === false) return null;
    const latitude = asNumber(data.latitude);
    const longitude = asNumber(data.longitude);
    if (latitude === null || longitude === null || !isUsableCoordinate(latitude, longitude)) return null;
    const timezone = asRecord(data.timezone);
    return {
      latitude,
      longitude,
      name: usablePlaceName(asString(data.city) || asString(data.region)),
      timeZone: asString(timezone?.id) || browserTimeZone(),
      hasCoordinates: true
    };
  } catch {
    return null;
  }
}

export async function resolvePondPlace(): Promise<PondPlace> {
  const position = await readGeolocation();
  if (position && isUsableCoordinate(position.coords.latitude, position.coords.longitude)) {
    const { latitude, longitude } = position.coords;
    return {
      latitude,
      longitude,
      name: await reversePlaceName(latitude, longitude),
      timeZone: browserTimeZone(),
      hasCoordinates: true
    };
  }
  return await readIpPlace() ?? {
    latitude: 0,
    longitude: 0,
    name: "your area",
    timeZone: browserTimeZone(),
    hasCoordinates: false
  };
}

export async function fetchPondWeather(place: PondPlace): Promise<PondWeatherReading> {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,weather_code,is_day,rain,snowfall,cloud_cover,wind_speed_10m",
    daily: "sunrise,sunset",
    timezone: "auto",
    timeformat: "unixtime",
    forecast_days: "1"
  });
  const data = asRecord(await readJson(`https://api.open-meteo.com/v1/forecast?${params.toString()}`));
  const current = asRecord(data?.current);
  const daily = asRecord(data?.daily);
  const code = asNumber(current?.weather_code) ?? 0;
  const wind = asNumber(current?.wind_speed_10m) ?? 0;
  const temperature = asNumber(current?.temperature_2m);
  const sunrise = Array.isArray(daily?.sunrise) ? asNumber(daily.sunrise[0]) : null;
  const sunset = Array.isArray(daily?.sunset) ? asNumber(daily.sunset[0]) : null;
  return {
    weather: weatherForCode(code),
    sky: pondSkyForCode(code, wind),
    label: weatherCaption(conditionForCode(code), place.name, temperature),
    timeZone: asString(data?.timezone) || place.timeZone,
    sunriseMs: sunrise === null ? Number.NaN : sunrise * 1000,
    sunsetMs: sunset === null ? Number.NaN : sunset * 1000
  };
}
