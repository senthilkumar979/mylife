import { pondSkyLook, type PondSky } from "@/lib/pond/live/sky";
import type { LivePad, LiveRing, LiveWeatherBit } from "@/lib/pond/live/types";
import { drawFog, drawSnow, drawStorm, drift, haze, type LiveStorm } from "@/lib/pond/live/weatherExtra";

const TAU = Math.PI * 2;

export type { LiveStorm };

export function makeWeatherBits(width: number, height: number, sky: PondSky): LiveWeatherBit[] {
  const look = pondSkyLook(sky);
  const count = Math.round((look.rain || look.snow) * Math.min(1, (width * height) / 900_000 + 0.3));
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    v: 0.6 + Math.random() * 0.8,
    p: Math.random() * TAU
  }));
}

export function drawPondWeather(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  time: number,
  slow: number,
  sky: PondSky,
  bits: LiveWeatherBit[],
  pads: LivePad[],
  rings: LiveRing[],
  storm: LiveStorm
): void {
  const look = pondSkyLook(sky);
  ctx.fillStyle = `rgba(20,34,48,${look.dim})`;
  ctx.fillRect(0, 0, width, height);
  const big = Math.max(width, height);
  if (look.cloud) drawClouds(ctx, width, height, time, look.cloud, look.wind, big);
  if (look.wind > 0.35) drawWind(ctx, width, height, scale, time, look.wind);
  if (look.rain) drawRain(ctx, width, height, scale, slow, look.wind, bits, rings);
  if (look.snow) drawSnow(ctx, width, height, scale, time, slow, look.wind, bits, pads);
  if (look.fog) drawFog(ctx, width, height, time, look.fog, big);
  if (sky === "storm" && slow === 1) drawStorm(ctx, width, height, storm);
}

function drawClouds(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, cloud: number, wind: number, big: number): void {
  for (let i = 0; i < 5; i += 1) {
    const x = drift(i, 14 + wind * 90, time, width, big);
    const y = ((i * 0.37) % 1) * height;
    haze(ctx, x, y, big * 0.28, i % 2 ? `#06141c${cloud > 0.6 ? "77" : "55"}` : "#c6d4dc22");
  }
}

function drawWind(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number, time: number, wind: number): void {
  ctx.strokeStyle = "#e8fff41c";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 30 * wind ** 2; i += 1) {
    const x = (i * 173 + time * 260) % (width + 200) - 100;
    const y = (i * 97) % height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 35, y - 7, x + 75, y);
    ctx.stroke();
  }
  for (let i = 0; i < 14 * wind ** 2; i += 1) {
    const x = (i * 233 + time * (110 + i * 9)) % (width + 60) - 30;
    const y = (i * 149) % height + Math.sin(time * 2 + i) * 30;
    ctx.fillStyle = i % 2 ? "#c99a2e" : "#8a9a3a";
    ctx.beginPath();
    ctx.ellipse(x, y, 8 * scale, 4 * scale, time * 3 + i, 0, TAU);
    ctx.fill();
  }
}

function drawRain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  slow: number,
  wind: number,
  bits: LiveWeatherBit[],
  rings: LiveRing[]
): void {
  ctx.strokeStyle = "#d6ecff80";
  ctx.lineWidth = 1.2;
  for (const bit of bits) {
    const dx = wind * 9 * bit.v;
    const dy = 13 * bit.v;
    bit.x = (bit.x + dx * slow + width) % width;
    bit.y += dy * slow;
    ctx.beginPath();
    ctx.moveTo(bit.x, bit.y);
    ctx.lineTo(bit.x - dx * 1.6, bit.y - dy * 1.6);
    ctx.stroke();
    if (Math.random() < 0.025 * slow || bit.y > height) {
      rings.push({ x: bit.x, y: bit.y % height, r: 1, max: (12 + Math.random() * 16) * scale });
      bit.x = Math.random() * width;
      bit.y = Math.random() * height - 40;
    }
  }
}

