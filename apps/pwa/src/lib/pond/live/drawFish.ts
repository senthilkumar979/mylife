import { drawFinFan } from "@/lib/pond/live/fan";
import { bodyProfile } from "@/lib/pond/live/skin";
import type { LiveFish } from "@/lib/pond/live/types";

const TAU = Math.PI * 2;

export function drawLiveFish(ctx: CanvasRenderingContext2D, fish: LiveFish, scale: number, time: number, shadow: boolean): void {
  const width = fish.len * 0.145;
  const count = 40;
  const at = (u: number) => spineAt(fish, u);
  const pts = Array.from({ length: count + 1 }, (_, i) => at(i / count));
  const ang = (i: number) => {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(count, i + 1)];
    return Math.atan2(next.y - prev.y, next.x - prev.x);
  };
  const edge = (i: number, side: number, k = 1): [number, number] => {
    const angle = ang(i);
    const radius = bodyProfile(i / count) * width * side * k;
    return [pts[i].x - Math.sin(angle) * radius, pts[i].y + Math.cos(angle) * radius];
  };
  if (shadow) {
    drawShadow(ctx, pts, edge, ang, fish, width, scale, count);
    return;
  }
  drawFins(ctx, fish, pts, edge, ang, width, time, count);
  drawBody(ctx, fish, pts, count);
  drawDorsal(ctx, fish, pts, ang, width);
  drawBarbels(ctx, fish, edge, ang, width);
}

function spineAt(fish: LiveFish, u: number): { x: number; y: number; a: number } {
  const x = Math.min(u, 1) * 13;
  const i = Math.min(12, x | 0);
  const prev = fish.sp[i];
  const next = fish.sp[i + 1];
  const k = x - i;
  const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  const wave = Math.sin(fish.ph - u * 4) * fish.len * 0.06 * u ** 1.6;
  return { x: prev.x + (next.x - prev.x) * k - Math.sin(angle) * wave, y: prev.y + (next.y - prev.y) * k + Math.cos(angle) * wave, a: angle };
}

function drawShadow(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  edge: (i: number, side: number, k?: number) => [number, number],
  ang: (i: number) => number,
  fish: LiveFish,
  width: number,
  scale: number,
  count: number
): void {
  ctx.save();
  ctx.translate(24 * scale, 34 * scale);
  ctx.fillStyle = "#00100c40";
  ctx.beginPath();
  for (let i = 0; i <= count; i += 1) ctx.lineTo(...edge(i, 1));
  for (let i = count; i >= 0; i -= 1) ctx.lineTo(...edge(i, -1));
  ctx.fill();
  const tail = pts[count];
  ctx.fillStyle = "#00100c2a";
  ctx.beginPath();
  ctx.ellipse(tail.x + Math.cos(ang(count)) * fish.len * 0.14, tail.y + Math.sin(ang(count)) * fish.len * 0.14, fish.len * 0.17, width * 0.55, ang(count), 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFins(
  ctx: CanvasRenderingContext2D,
  fish: LiveFish,
  pts: Array<{ x: number; y: number }>,
  edge: (i: number, side: number, k?: number) => [number, number],
  ang: (i: number) => number,
  width: number,
  time: number,
  count: number
): void {
  const color = fish.kind[2];
  const flap = Math.sin(fish.ph * 0.9);
  for (const side of [-1, 1]) {
    const pectoral = edge(10, side, 0.8);
    drawFinFan(ctx, pectoral[0], pectoral[1], ang(10) + side * (1.05 + flap * 0.25 * side), width * 1.75, 0.55, color, false, time);
    const pelvic = edge(23, side, 0.7);
    drawFinFan(ctx, pelvic[0], pelvic[1], ang(23) + side * 0.7, width * 0.95, 0.4, color, false, time);
  }
  drawFinFan(ctx, pts[count - 2].x, pts[count - 2].y, ang(count) + Math.sin(fish.ph - 5.2) * 0.35, fish.len * 0.36, 0.62, color, true, time);
}

function drawBody(ctx: CanvasRenderingContext2D, fish: LiveFish, pts: Array<{ x: number; y: number }>, count: number): void {
  const texW = fish.tex.width;
  const texH = fish.tex.height;
  const drawH = (texH / texW) * fish.len;
  for (let i = count - 1; i >= 0; i -= 1) {
    const prev = pts[i];
    const next = pts[i + 1];
    const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
    ctx.save();
    ctx.translate(prev.x, prev.y);
    ctx.rotate(Math.atan2(next.y - prev.y, next.x - prev.x));
    ctx.drawImage(fish.tex, (i / count) * texW, 0, texW / count + 2, texH, 0, -drawH / 2, dist + 1.5, drawH);
    ctx.restore();
  }
}

function drawDorsal(ctx: CanvasRenderingContext2D, fish: LiveFish, pts: Array<{ x: number; y: number }>, ang: (i: number) => number, width: number): void {
  ctx.beginPath();
  for (let i = 13; i <= 29; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  for (let i = 29; i >= 13; i -= 1) {
    const angle = ang(i);
    const radius = Math.sin(((i - 13) / 16) * Math.PI) * width * 0.2 + Math.sin(fish.ph - i * 0.2) * width * 0.07;
    ctx.lineTo(pts[i].x - Math.sin(angle) * radius, pts[i].y + Math.cos(angle) * radius);
  }
  ctx.fillStyle = `${fish.kind[2]}aa`;
  ctx.fill();
  ctx.strokeStyle = "#7a520055";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawBarbels(ctx: CanvasRenderingContext2D, fish: LiveFish, edge: (i: number, side: number, k?: number) => [number, number], ang: (i: number) => number, width: number): void {
  const angle = ang(0) + Math.PI;
  ctx.strokeStyle = fish.kind[0];
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1]) {
    const [x, y] = edge(2, side, 0.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(angle + side * 0.5) * width * 0.5, y + Math.sin(angle + side * 0.5) * width * 0.5, x + Math.cos(angle + side * 1.5) * width * 0.65, y + Math.sin(angle + side * 1.5) * width * 0.65);
    ctx.stroke();
  }
}

