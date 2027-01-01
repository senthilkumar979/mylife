import { drawGarden, drawNearGrowth } from "@/lib/pond/garden";
import { createKoi, pondBounds, stepKoi, type KoiFish } from "@/lib/pond/koi";
import { drawKoi } from "@/lib/pond/koiDraw";
import { pondPalette } from "@/lib/pond/palette";
import type { PondPhase, PondSeason, PondWeather } from "@/lib/pond/scene";
import { drawWater, drawWaterFilm, drawRipples, stepRipples, type PondRipple } from "@/lib/pond/water";
import { createWeatherDrops, drawWeather, rainRipples, stepWeatherDrops, type WeatherDrop } from "@/lib/pond/weatherFx";

export interface PondScene {
  width: number;
  height: number;
  time: number;
  phase: PondPhase;
  weather: PondWeather;
  season: PondSeason;
  fish: KoiFish[];
  ripples: PondRipple[];
  drops: WeatherDrop[];
}

export function createPondScene(width: number, height: number, phase: PondPhase, weather: PondWeather, season: PondSeason): PondScene {
  return {
    width,
    height,
    time: 0,
    phase,
    weather,
    season,
    fish: createKoi(width, height),
    ripples: [],
    drops: createWeatherDrops(width, height, weather)
  };
}

export function resizePondScene(scene: PondScene, width: number, height: number): void {
  scene.width = width;
  scene.height = height;
  scene.fish = createKoi(width, height);
  scene.drops = createWeatherDrops(width, height, scene.weather);
}

export function syncPondAtmosphere(scene: PondScene, phase: PondPhase, weather: PondWeather, season: PondSeason): void {
  scene.phase = phase;
  scene.season = season;
  if (scene.weather === weather) return;
  scene.weather = weather;
  scene.drops = createWeatherDrops(scene.width, scene.height, weather);
}

export function stepPondScene(scene: PondScene, dt: number, reduceMotion: boolean): void {
  if (reduceMotion) return;
  scene.time += dt;
  const bounds = pondBounds(scene.width, scene.height);
  for (const fish of scene.fish) stepKoi(fish, dt, bounds);
  stepWeatherDrops(scene.drops, dt, scene.width, scene.height, scene.weather);
  scene.ripples = stepRipples(scene.ripples, dt);
  if (scene.weather === "rain" && Math.random() < 0.35) scene.ripples.push(...rainRipples(scene.drops, scene.width, scene.height, scene.weather));
  if (Math.random() < 0.04) {
    const fish = scene.fish[Math.floor(scene.time * 3) % scene.fish.length];
    if (fish) scene.ripples.push({ x: fish.x, y: fish.y, radius: 4, life: 0.8 });
  }
}

export function drawPondScene(ctx: CanvasRenderingContext2D, scene: PondScene): void {
  const palette = pondPalette(scene.phase, scene.weather, scene.season);
  ctx.clearRect(0, 0, scene.width, scene.height);
  drawGarden(ctx, scene.width, scene.height, scene.time, palette, scene.phase, scene.season);
  drawWater(ctx, scene.width, scene.height, scene.time, palette);
  const ordered = [...scene.fish].sort((left, right) => left.y - right.y);
  for (const fish of ordered) drawKoi(ctx, fish, palette.light);
  drawWaterFilm(ctx, scene.width, scene.height, palette);
  drawRipples(ctx, scene.ripples, palette.light);
  drawNearGrowth(ctx, scene.width, scene.height, scene.time, palette, scene.season);
  drawWeather(ctx, scene.drops, scene.weather, scene.width, scene.height, scene.time);
}
