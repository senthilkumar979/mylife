import { pondBounds, type PondBounds } from "@/lib/pond/koi";
import type { PondPalette } from "@/lib/pond/palette";

export interface PondRipple {
  x: number;
  y: number;
  radius: number;
  life: number;
}

export function waterRect(bounds: PondBounds): { left: number; top: number; width: number; height: number } {
  return { left: bounds.cx - bounds.rx, top: bounds.cy - bounds.ry, width: bounds.rx * 2, height: bounds.ry * 2 };
}

export function drawWater(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, palette: PondPalette): PondBounds {
  const bounds = pondBounds(width, height);
  const rect = waterRect(bounds);
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.left, rect.top, rect.width, rect.height);
  ctx.clip();
  const fill = ctx.createLinearGradient(0, rect.top, 0, rect.top + rect.height);
  fill.addColorStop(0, palette.waterLight);
  fill.addColorStop(0.28, palette.waterMid);
  fill.addColorStop(1, palette.waterDeep);
  ctx.fillStyle = fill;
  ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
  drawReflection(ctx, rect, palette);
  drawSurfaceDrift(ctx, bounds, time, palette.light);
  drawSurfaceSheen(ctx, bounds, time, palette);
  ctx.restore();
  return bounds;
}

export function drawWaterFilm(ctx: CanvasRenderingContext2D, width: number, height: number, palette: PondPalette): void {
  const rect = waterRect(pondBounds(width, height));
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.left, rect.top, rect.width, rect.height);
  ctx.clip();
  ctx.fillStyle = `rgba(12, 28, 30, ${0.1 + (1 - palette.light) * 0.12})`;
  ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
  ctx.restore();
}

export function drawRipples(ctx: CanvasRenderingContext2D, ripples: PondRipple[], light: number): void {
  for (const ripple of ripples) {
    ctx.beginPath();
    ctx.ellipse(ripple.x, ripple.y, ripple.radius, ripple.radius * 0.38, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(220, 232, 228, ${Math.max(0, ripple.life) * (0.14 + light * 0.18)})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function stepRipples(ripples: PondRipple[], dt: number): PondRipple[] {
  return ripples
    .map(ripple => ({ ...ripple, radius: ripple.radius + dt * 26, life: ripple.life - dt * 0.55 }))
    .filter(ripple => ripple.life > 0);
}

function drawReflection(ctx: CanvasRenderingContext2D, rect: { left: number; top: number; width: number; height: number }, palette: PondPalette): void {
  const sky = ctx.createLinearGradient(0, rect.top, 0, rect.top + rect.height * 0.28);
  sky.addColorStop(0, palette.skyBottom);
  sky.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.22 + palette.light * 0.1;
  ctx.fillStyle = sky;
  ctx.fillRect(rect.left, rect.top, rect.width, rect.height * 0.28);
  ctx.globalAlpha = 1;
}

function drawSurfaceDrift(ctx: CanvasRenderingContext2D, bounds: PondBounds, time: number, light: number): void {
  ctx.globalAlpha = 0.028 + light * 0.03;
  ctx.fillStyle = "#d7e6df";
  for (let index = 0; index < 5; index += 1) {
    const x = bounds.cx - bounds.rx * 0.55 + Math.sin(time * 0.22 + index * 1.4) * bounds.rx * 0.42;
    const y = bounds.cy + Math.cos(time * 0.18 + index) * bounds.ry * 0.38;
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + (index % 3) * 8, 5, 0.2 * index, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSurfaceSheen(ctx: CanvasRenderingContext2D, bounds: PondBounds, time: number, palette: PondPalette): void {
  const rect = waterRect(bounds);
  const sheen = ctx.createLinearGradient(rect.left, rect.top, rect.left + rect.width, rect.top + rect.height * 0.4);
  sheen.addColorStop(0, `rgba(255,255,255,${0.025 + palette.light * 0.06})`);
  sheen.addColorStop(0.45, "rgba(255,255,255,0)");
  sheen.addColorStop(1, `rgba(170, 200, 210, ${0.025 + palette.light * 0.035})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
  ctx.globalAlpha = 0.08 * palette.light;
  ctx.fillStyle = "#eef6f2";
  ctx.beginPath();
  ctx.ellipse(bounds.cx - bounds.rx * 0.2 + Math.sin(time * 0.35) * 10, rect.top + rect.height * 0.18, bounds.rx * 0.2, 10, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}
