import { drawFlies, drawPhaseLight, drawSurfaceLight } from "@/lib/pond/live/atmosphere";
import { makePondBed } from "@/lib/pond/live/bed";
import { drawLiveFish } from "@/lib/pond/live/drawFish";
import { makeLiveFish, stepLiveFish } from "@/lib/pond/live/fish";
import { drawPads, drawRings, drawWeeds, makeFlies, makePads, makeWeeds } from "@/lib/pond/live/scenery";
import { pondSkyLook, type PondSky } from "@/lib/pond/live/sky";
import type { LiveFish, LiveFly, LivePad, LiveRing, LiveWeatherBit, LiveWeed, PondPoint } from "@/lib/pond/live/types";
import { drawPondWeather, makeWeatherBits, type LiveStorm } from "@/lib/pond/live/weather";
import type { PondPhase, PondSeason } from "@/lib/pond/scene";

export interface LivePond {
  width: number;
  height: number;
  scale: number;
  time: number;
  slow: number;
  phase: PondPhase;
  sky: PondSky;
  season: PondSeason;
  bed: HTMLCanvasElement;
  fish: LiveFish[];
  pads: LivePad[];
  weeds: LiveWeed[];
  rings: LiveRing[];
  flies: LiveFly[];
  food: PondPoint[];
  bits: LiveWeatherBit[];
  storm: LiveStorm;
}

export function createLivePond(width: number, height: number, phase: PondPhase, sky: PondSky, season: PondSeason, reduceMotion: boolean): LivePond {
  const scale = pondScale(width, height);
  const count = width < 600 ? 5 : 8;
  return {
    width, height, scale, time: 0, slow: reduceMotion ? 0.35 : 1, phase, sky, season,
    bed: makePondBed(width, height, scale),
    fish: Array.from({ length: count }, (_, index) => makeLiveFish(width, height, scale, index)),
    pads: makePads(width, height, scale, season),
    weeds: makeWeeds(width, height, scale),
    rings: [],
    flies: makeFlies(width, height),
    food: [],
    bits: makeWeatherBits(width, height, sky),
    storm: { flash: 0, bolt: null }
  };
}

export function resizeLivePond(pond: LivePond, width: number, height: number): void {
  const count = pond.fish.length;
  const next = createLivePond(width, height, pond.phase, pond.sky, pond.season, pond.slow < 1);
  next.fish = Array.from({ length: count }, (_, index) => makeLiveFish(width, height, next.scale, index));
  Object.assign(pond, next, { time: pond.time });
}

export function syncLivePond(pond: LivePond, phase: PondPhase, sky: PondSky, season: PondSeason): void {
  pond.phase = phase;
  if (pond.season !== season) {
    pond.season = season;
    pond.pads = makePads(pond.width, pond.height, pond.scale, season);
  }
  if (pond.sky === sky) return;
  pond.sky = sky;
  pond.bits = makeWeatherBits(pond.width, pond.height, sky);
  pond.storm = { flash: 0, bolt: null };
}

export function feedLivePond(pond: LivePond, x: number, y: number): void {
  const feedX = Math.max(0, Math.min(pond.width, x));
  const feedY = Math.max(0, Math.min(pond.height, y));
  pond.rings.push({ x: feedX, y: feedY, r: 2 });
  for (let i = 0; i < 4; i += 1) {
    pond.food.push({ x: feedX + (Math.random() - 0.5) * 36, y: feedY + (Math.random() - 0.5) * 36 });
  }
  if (pond.food.length > 40) pond.food.splice(0, pond.food.length - 40);
}

export function addLiveFish(pond: LivePond): void {
  if (pond.fish.length >= 24) return;
  pond.fish.push(makeLiveFish(pond.width, pond.height, pond.scale, pond.fish.length, pond.width / 2, pond.height / 2));
}

export function stepLivePond(pond: LivePond, paused: boolean): void {
  if (paused) return;
  const look = pondSkyLook(pond.sky);
  pond.time += 0.016 * pond.slow;
  for (const fish of pond.fish) stepLiveFish(fish, pond.width, pond.height, pond.scale, pond.time, pond.slow, pond.food, pond.rings, look.speed);
  if (!look.rain && !look.snow && Math.random() < 0.01 * pond.slow) {
    pond.rings.push({ x: Math.random() * pond.width, y: Math.random() * pond.height, r: 2 });
  }
}

export function drawLivePond(ctx: CanvasRenderingContext2D, pond: LivePond): void {
  const look = pondSkyLook(pond.sky);
  ctx.drawImage(pond.bed, 0, 0, pond.width, pond.height);
  drawWeeds(ctx, pond.weeds, pond.time, pond.scale, look.wind);
  for (const fish of pond.fish) drawLiveFish(ctx, fish, pond.scale, pond.time, true);
  for (const fish of pond.fish) drawLiveFish(ctx, fish, pond.scale, pond.time, false);
  drawFood(ctx, pond.food, pond.scale);
  drawSurfaceLight(ctx, pond.width, pond.height, pond.time, pond.phase === "night" || pond.phase === "dusk");
  pond.rings = drawRings(ctx, pond.rings, pond.scale, pond.slow);
  drawPads(ctx, pond.pads, pond.time, pond.scale, look.wind);
  drawPhaseLight(ctx, pond.width, pond.height, pond.scale, pond.phase);
  drawPondWeather(ctx, pond.width, pond.height, pond.scale, pond.time, pond.slow, pond.sky, pond.bits, pond.pads, pond.rings, pond.storm);
  if (!look.rain && !look.snow) drawFlies(ctx, pond.flies, pond.width, pond.height, pond.time, pond.phase === "night", pond.slow);
}

function drawFood(ctx: CanvasRenderingContext2D, food: PondPoint[], scale: number): void {
  ctx.fillStyle = "#b9803f";
  for (const pellet of food) {
    ctx.beginPath();
    ctx.ellipse(pellet.x, pellet.y, 3.5 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function pondScale(width: number, height: number): number {
  return Math.max(0.42, Math.min(1.15, Math.min(width, height) / 520));
}
