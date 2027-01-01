import { pondBounds } from "@/lib/pond/koi";
import type { PondPalette } from "@/lib/pond/palette";
import type { PondPhase, PondSeason } from "@/lib/pond/scene";
import { waterRect } from "@/lib/pond/water";

export function drawGarden(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, palette: PondPalette, phase: PondPhase, season: PondSeason): void {
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.36);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  drawOrb(ctx, width, height, phase, palette.light);
  drawTreeline(ctx, width, height, palette, season, time);
  ctx.fillStyle = palette.bank;
  ctx.fillRect(0, height * 0.33, width, height);
  const rect = waterRect(pondBounds(width, height));
  drawShore(ctx, rect.left, rect.top, rect.width, palette, true);
}

export function drawNearGrowth(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, palette: PondPalette, season: PondSeason): void {
  const rect = waterRect(pondBounds(width, height));
  drawShore(ctx, rect.left, rect.top + rect.height, rect.width, palette, false);
  drawReeds(ctx, width * 0.025, height * 0.99, 9, palette.reed, time, 1);
  drawReeds(ctx, width * 0.955, height * 0.985, 8, palette.reed, time + 1.4, -1);
  if (season !== "winter") drawPads(ctx, width, height, palette, season);
}

function drawOrb(ctx: CanvasRenderingContext2D, width: number, height: number, phase: PondPhase, light: number): void {
  const night = phase === "night";
  ctx.fillStyle = night ? `rgba(206, 214, 224, ${0.04 + light * 0.05})` : `rgba(255, 220, 160, ${0.08 + light * 0.1})`;
  ctx.beginPath();
  ctx.arc(width * 0.84, height * 0.13, night ? 16 : 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = night ? "rgba(226, 230, 214, 0.88)" : "rgba(255, 236, 196, 0.94)";
  ctx.arc(width * 0.84, height * 0.13, night ? 6.5 : 11, 0, Math.PI * 2);
  ctx.fill();
}

function drawTreeline(ctx: CanvasRenderingContext2D, width: number, height: number, palette: PondPalette, season: PondSeason, time: number): void {
  drawCanopy(ctx, width, height * 0.27, height * 0.4, 11, 0.013, time * 0.08, palette.bankDark);
  drawCanopy(ctx, width, height * 0.3, height * 0.42, 8, 0.021, time * 0.1 + 1.2, palette.plant);
  if (season === "winter") return;
  drawCanopy(ctx, width, height * 0.325, height * 0.43, 5, 0.034, time * 0.12 + 2.4, palette.bankDark);
}

function drawCanopy(ctx: CanvasRenderingContext2D, width: number, base: number, floor: number, amp: number, freq: number, phase: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, floor);
  for (let x = 0; x <= width; x += 8) {
    const y = base + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.7 + phase * 1.4) * amp * 0.35;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, floor);
  ctx.closePath();
  ctx.fill();
}

function drawShore(ctx: CanvasRenderingContext2D, left: number, y: number, width: number, palette: PondPalette, far: boolean): void {
  ctx.fillStyle = palette.bankDark;
  ctx.beginPath();
  ctx.moveTo(left, y);
  for (let x = left; x <= left + width; x += 10) {
    ctx.lineTo(x, y + (far ? 5 : -4) + Math.sin(x * 0.045) * 2.4);
  }
  ctx.lineTo(left + width, y + (far ? 14 : -12));
  ctx.lineTo(left, y + (far ? 14 : -12));
  ctx.fill();
  const stones = far ? 3 : 4;
  for (let index = 0; index < stones; index += 1) {
    const x = left + width * (0.18 + index * 0.22) + Math.sin(index * 1.7) * 22;
    ctx.fillStyle = palette.stone;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(x, y + (far ? 5 : -3), 22 + (index % 2) * 8, far ? 4.5 : 6, 0.15 * index, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawReeds(ctx: CanvasRenderingContext2D, x: number, y: number, count: number, color: string, time: number, dir: number): void {
  ctx.lineCap = "round";
  for (let index = 0; index < count; index += 1) {
    const sway = Math.sin(time * 0.9 + index * 0.7) * (5 + index % 3) * dir;
    const height = 78 + (index % 4) * 14;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1 + (index % 3) * 0.35;
    ctx.beginPath();
    ctx.moveTo(x + index * 3.6 * dir, y);
    ctx.quadraticCurveTo(x + index * 3.2 * dir + sway * 0.4, y - height * 0.45, x + index * 2.4 * dir + sway, y - height);
    ctx.stroke();
  }
}

function drawPads(ctx: CanvasRenderingContext2D, width: number, height: number, palette: PondPalette, season: PondSeason): void {
  const pads = season === "summer" ? 5 : 3;
  ctx.fillStyle = palette.plant;
  for (let index = 0; index < pads; index += 1) {
    ctx.beginPath();
    ctx.ellipse(width * (0.28 + index * 0.1), height * (0.58 + (index % 2) * 0.05), 18, 8, 0.2, 0.2, Math.PI * 1.85);
    ctx.fill();
  }
}
