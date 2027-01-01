import type { LiveFly, LivePad, LiveRing, LiveWeed } from "@/lib/pond/live/types";
import type { PondSeason } from "@/lib/pond/scene";

const TAU = Math.PI * 2;
const PAD_SPOTS = [[0.1, 0.16], [0.18, 0.1], [0.86, 0.2], [0.93, 0.31], [0.82, 0.78], [0.12, 0.76], [0.22, 0.84]] as const;

export function makePads(width: number, height: number, scale: number, season: PondSeason): LivePad[] {
  if (season === "winter") return PAD_SPOTS.slice(0, 3).map(([x, y], i) => padAt(x * width, y * height, scale, i, false));
  return PAD_SPOTS.map(([x, y], i) => padAt(x * width, y * height, scale, i, season !== "autumn" && i % 3 === 0));
}

export function makeWeeds(width: number, height: number, scale: number): LiveWeed[] {
  const weeds: LiveWeed[] = [];
  const corners = [[0, 0], [width, 0], [0, height], [width, height], [width * 0.5, height], [0, height * 0.5], [width, height * 0.55]];
  for (const [x, y] of corners) {
    for (let i = 0; i < 16; i += 1) {
      weeds.push({
        x: x + (Math.random() - 0.5) * 100 * scale,
        y: y + (Math.random() - 0.5) * 100 * scale,
        a: Math.atan2(height / 2 - y, width / 2 - x) + (Math.random() - 0.5) * 2,
        l: (50 + Math.random() * 100) * scale,
        h: 75 + Math.random() * 65,
        p: Math.random() * TAU
      });
    }
  }
  return weeds;
}

export function makeFlies(width: number, height: number): LiveFly[] {
  return [0, 1].map(() => ({ x: Math.random() * width, y: Math.random() * height, a: Math.random() * TAU }));
}

export function drawWeeds(ctx: CanvasRenderingContext2D, weeds: LiveWeed[], time: number, scale: number, wind = 0): void {
  ctx.lineCap = "round";
  for (const weed of weeds) {
    const angle = weed.a + Math.sin(time * (0.8 + wind * 2) + weed.p) * (0.18 + wind * 0.25);
    ctx.strokeStyle = `hsl(${weed.h},42%,${22 + weed.l % 14}%)`;
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(weed.x, weed.y);
    ctx.quadraticCurveTo(weed.x + Math.cos(weed.a) * weed.l * 0.6, weed.y + Math.sin(weed.a) * weed.l * 0.6, weed.x + Math.cos(angle) * weed.l, weed.y + Math.sin(angle) * weed.l);
    ctx.stroke();
  }
}

export function drawPads(ctx: CanvasRenderingContext2D, pads: LivePad[], time: number, scale: number, wind = 0): void {
  pads.forEach((pad, index) => drawPad(ctx, pad, index, time, scale, wind));
}

export function drawRings(ctx: CanvasRenderingContext2D, rings: LiveRing[], scale: number, slow: number): LiveRing[] {
  const next = rings.filter(ring => ring.r < (ring.max ?? 70 * scale));
  for (const ring of next) {
    const max = ring.max ?? 70 * scale;
    ring.r += 0.8 * slow;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = `rgba(220,255,245,${0.5 * (1 - ring.r / max)})`;
    for (const size of [1, 0.6]) {
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r * size, 0, TAU);
      ctx.stroke();
    }
  }
  return next;
}

function padAt(x: number, y: number, scale: number, index: number, flower: boolean): LivePad {
  return { x, y, r: (32 + Math.random() * 30) * scale, a: Math.random() * TAU, fl: flower };
}

function drawPad(ctx: CanvasRenderingContext2D, pad: LivePad, index: number, time: number, scale: number, wind: number): void {
  const x = pad.x + Math.sin(time * (0.5 + wind) + index) * (4 + wind * 12);
  const y = pad.y + Math.cos(time * 0.4 + index) * 3;
  const angle = pad.a + Math.sin(time * 0.3 + index) * 0.08;
  leaf(ctx, x + 14 * scale, y + 20 * scale, pad.r, angle, "#0005");
  const fill = ctx.createRadialGradient(x, y, 0, x, y, pad.r);
  fill.addColorStop(0, "#7fae4a");
  fill.addColorStop(1, "#2f6b35");
  leaf(ctx, x, y, pad.r, angle, fill);
  ctx.strokeStyle = "#cfe59a44";
  ctx.lineWidth = 1;
  for (let k = 1; k < 10; k += 1) {
    const bearing = angle + 0.25 + k * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(bearing) * pad.r * 0.9, y + Math.sin(bearing) * pad.r * 0.9);
    ctx.stroke();
  }
  if (pad.fl) drawLotus(ctx, x, y, pad.r);
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, angle: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, angle + 0.25, angle + TAU - 0.05);
  ctx.fill();
}

function drawLotus(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  const petals: Array<[number, string, number]> = [[0.7, "#e783a8", 9], [0.52, "#f4abc6", 8], [0.34, "#fddbe6", 6]];
  petals.forEach(([size, color, count], ring) => {
    for (let k = 0; k < count; k += 1) {
      const bearing = (k * TAU) / count + ring * 0.4;
      const dist = radius * size * 0.5;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(bearing) * dist, y + Math.sin(bearing) * dist, dist, dist * 0.42, bearing, 0, TAU);
      ctx.fill();
    }
  });
  ctx.fillStyle = "#f2c53d";
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 0.11, radius * 0.11, 0, 0, TAU);
  ctx.fill();
}
