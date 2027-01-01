import { pondBounds } from "@/lib/pond/koi";
import type { PondRipple } from "@/lib/pond/water";
import type { PondWeather } from "@/lib/pond/scene";

export interface WeatherDrop {
  x: number;
  y: number;
  speed: number;
  length: number;
}

export function createWeatherDrops(width: number, height: number, weather: PondWeather): WeatherDrop[] {
  if (weather !== "rain" && weather !== "snow") return [];
  const count = weather === "rain" ? 70 : 46;
  return Array.from({ length: count }, (_, index) => ({
    x: (index * 97) % width,
    y: (index * 53) % height,
    speed: weather === "rain" ? 280 + (index % 5) * 40 : 28 + (index % 4) * 10,
    length: weather === "rain" ? 10 + (index % 4) * 3 : 1.6 + (index % 3)
  }));
}

export function stepWeatherDrops(drops: WeatherDrop[], dt: number, width: number, height: number, weather: PondWeather): void {
  for (const drop of drops) {
    drop.y += drop.speed * dt;
    drop.x += weather === "rain" ? dt * 40 : Math.sin(drop.y * 0.04) * dt * 18;
    if (drop.y > height) {
      drop.y = -8;
      drop.x = (drop.x + 47) % width;
    }
  }
}

export function rainRipples(drops: WeatherDrop[], width: number, height: number, weather: PondWeather): PondRipple[] {
  if (weather !== "rain") return [];
  const bounds = pondBounds(width, height);
  return drops
    .filter((drop, index) => index % 11 === 0 && drop.y > bounds.cy - bounds.ry && drop.y < bounds.cy + bounds.ry)
    .slice(0, 4)
    .map(drop => ({ x: drop.x, y: Math.min(drop.y, bounds.cy + bounds.ry * 0.7), radius: 2, life: 0.7 }));
}

export function drawWeather(ctx: CanvasRenderingContext2D, drops: WeatherDrop[], weather: PondWeather, width: number, height: number, time: number): void {
  if (weather === "cloud" || weather === "rain") drawClouds(ctx, width, height, time, weather === "rain" ? 0.34 : 0.24);
  if (weather === "rain") drawRain(ctx, drops);
  if (weather === "snow") drawSnow(ctx, drops);
}

function drawClouds(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, alpha: number): void {
  ctx.fillStyle = `rgba(62, 70, 76, ${alpha})`;
  for (let index = 0; index < 4; index += 1) {
    const x = ((time * 9 + index * 210) % (width + 220)) - 110;
    const y = height * (0.08 + (index % 3) * 0.045);
    ctx.beginPath();
    ctx.ellipse(x, y, 78, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 36, y + 3, 48, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 28, y + 2, 40, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRain(ctx: CanvasRenderingContext2D, drops: WeatherDrop[]): void {
  ctx.strokeStyle = "rgba(214, 226, 230, 0.38)";
  ctx.lineWidth = 1;
  for (const drop of drops) {
    ctx.beginPath();
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x + 2, drop.y + drop.length);
    ctx.stroke();
  }
}

function drawSnow(ctx: CanvasRenderingContext2D, drops: WeatherDrop[]): void {
  ctx.fillStyle = "rgba(245, 248, 250, 0.82)";
  for (const drop of drops) {
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.length, 0, Math.PI * 2);
    ctx.fill();
  }
}
