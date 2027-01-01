import type { KoiFish } from "@/lib/pond/koi";

const VARIANTS = [
  { body: "#efe6d6", patch: "#b6432c", fin: "rgba(214, 196, 176, 0.72)" },
  { body: "#c9923f", patch: "#e8c98a", fin: "rgba(184, 132, 58, 0.7)" },
  { body: "#e7dfd2", patch: "#2c2b28", fin: "rgba(196, 186, 172, 0.7)" },
  { body: "#c5cbc8", patch: "#a34836", fin: "rgba(168, 176, 172, 0.68)" },
  { body: "#f1ebe2", patch: "#c9a056", fin: "rgba(214, 206, 192, 0.7)" },
  { body: "#b85a38", patch: "#efe0cc", fin: "rgba(154, 74, 48, 0.7)" }
] as const;

export function drawKoi(ctx: CanvasRenderingContext2D, fish: KoiFish, light: number): void {
  const colors = VARIANTS[fish.variant % VARIANTS.length];
  const depth = 0.82 + Math.min(0.22, Math.max(0, fish.y / 980));
  const wag = Math.sin(fish.phase);
  ctx.save();
  ctx.translate(fish.x, fish.y);
  ctx.rotate(fish.angle);
  ctx.scale(depth, depth * 0.88);
  ctx.globalAlpha = 0.7 + light * 0.26;
  drawShadow(ctx, fish.length);
  drawTail(ctx, fish.length, wag, colors.fin);
  drawBody(ctx, fish.length, colors.body, colors.patch, wag);
  ctx.restore();
}

function drawShadow(ctx: CanvasRenderingContext2D, length: number): void {
  ctx.fillStyle = "rgba(4, 10, 10, 0.28)";
  ctx.beginPath();
  ctx.ellipse(2, 6, length * 0.38, length * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBody(ctx: CanvasRenderingContext2D, length: number, body: string, patch: string, wag: number): void {
  const bend = wag * length * 0.025;
  const gradient = ctx.createLinearGradient(0, -length * 0.12, 0, length * 0.12);
  gradient.addColorStop(0, shade(body, 1.08));
  gradient.addColorStop(0.5, body);
  gradient.addColorStop(1, shade(body, 0.72));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(-length * 0.42, bend);
  ctx.bezierCurveTo(-length * 0.12, -length * 0.13 + bend, length * 0.22, -length * 0.1, length * 0.5, 0);
  ctx.bezierCurveTo(length * 0.22, length * 0.1, -length * 0.12, length * 0.13 + bend, -length * 0.42, bend);
  ctx.fill();
  ctx.fillStyle = patch;
  ctx.beginPath();
  ctx.ellipse(length * 0.08, -length * 0.01, length * 0.14, length * 0.055, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-length * 0.12, length * 0.02 + bend * 0.4, length * 0.08, length * 0.04, -0.3, 0, Math.PI * 2);
  ctx.fill();
  drawFins(ctx, length, wag, shade(body, 0.78));
  ctx.fillStyle = "rgba(22, 24, 22, 0.9)";
  ctx.beginPath();
  ctx.arc(length * 0.36, -length * 0.022, Math.max(1.2, length * 0.018), 0, Math.PI * 2);
  ctx.fill();
}

function drawFins(ctx: CanvasRenderingContext2D, length: number, wag: number, fin: string): void {
  ctx.fillStyle = fin;
  ctx.globalAlpha *= 0.82;
  ctx.beginPath();
  ctx.ellipse(length * 0.04, -length * 0.12, length * 0.1, length * 0.028, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(length * 0.12, length * 0.09, length * 0.09, length * 0.024, 0.55 + wag * 0.18, 0, Math.PI * 2);
  ctx.ellipse(length * 0.12, -length * 0.09, length * 0.09, length * 0.024, -0.55 - wag * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha /= 0.82;
}

function drawTail(ctx: CanvasRenderingContext2D, length: number, wag: number, fin: string): void {
  ctx.save();
  ctx.translate(-length * 0.42, 0);
  ctx.rotate(wag * 0.42);
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-length * 0.16, -length * 0.07, -length * 0.3, -length * 0.16);
  ctx.quadraticCurveTo(-length * 0.2, -length * 0.02, -length * 0.12, 0);
  ctx.quadraticCurveTo(-length * 0.2, length * 0.03, -length * 0.3, length * 0.15);
  ctx.quadraticCurveTo(-length * 0.16, length * 0.06, 0, 0);
  ctx.fill();
  ctx.restore();
}

function shade(color: string, amount: number): string {
  const hex = color.replace("#", "");
  const channel = (start: number) => Math.max(0, Math.min(255, Math.round(Number.parseInt(hex.slice(start, start + 2), 16) * amount)));
  return `rgb(${channel(0)}, ${channel(2)}, ${channel(4)})`;
}
