import type { LiveFly } from "@/lib/pond/live/types";
import type { PondPhase } from "@/lib/pond/scene";

const TAU = Math.PI * 2;

export function drawSurfaceLight(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, night: boolean): void {
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 2;
  ctx.strokeStyle = night ? "#8fb4ff08" : "#d8fff00d";
  for (let i = 0; i < 45; i += 1) {
    const x = (i * 197 + Math.sin(time * 0.6 + i) * 30) % width;
    const y = (i * 131 + Math.cos(time * 0.5 + i * 2) * 30) % height;
    ctx.beginPath();
    ctx.ellipse(x, y, 30 + 20 * Math.sin(time + i) ** 2, 12 + 8 * Math.cos(time * 0.7 + i) ** 2, i, 0, TAU * 0.7);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
}

export function drawPhaseLight(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number, phase: PondPhase): void {
  const night = phase === "night" ? 0.55 : phase === "dusk" ? 0.28 : phase === "dawn" ? 0.16 : 0;
  if (night <= 0) return;
  ctx.fillStyle = phase === "dawn" ? `rgba(48, 28, 18, ${night})` : `rgba(4, 11, 42, ${night})`;
  ctx.fillRect(0, 0, width, height);
  if (phase !== "night" && phase !== "dusk") return;
  const moon = ctx.createRadialGradient(width * 0.7, height * 0.25, 0, width * 0.7, height * 0.25, 130 * scale);
  moon.addColorStop(0, "#e8f0ffaa");
  moon.addColorStop(0.18, "#cddcff55");
  moon.addColorStop(1, "#0000");
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, width, height);
}

export function drawFlies(ctx: CanvasRenderingContext2D, flies: LiveFly[], width: number, height: number, time: number, night: boolean, slow: number): void {
  for (const fly of flies) {
    fly.a += (Math.random() - 0.5) * 0.4;
    fly.x = (fly.x + Math.cos(fly.a) * 1.4 * slow + width) % width;
    fly.y = (fly.y + Math.sin(fly.a) * 1.4 * slow + height) % height;
    if (night) {
      fillDot(ctx, fly.x, fly.y, 10, "#eaff7a22");
      fillDot(ctx, fly.x, fly.y, 2.5, "#f4ffb0");
      continue;
    }
    const wing = 7 + Math.sin(time * 60) * 3;
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#dff6ffaa";
      ctx.beginPath();
      ctx.ellipse(fly.x - Math.sin(fly.a) * wing * side, fly.y + Math.cos(fly.a) * wing * side, wing, 2.5, fly.a + 1.57, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "#2aa7c9";
    ctx.beginPath();
    ctx.ellipse(fly.x - Math.cos(fly.a) * 6, fly.y - Math.sin(fly.a) * 6, 11, 2, fly.a, 0, TAU);
    ctx.fill();
  }
}

function fillDot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius, 0, 0, TAU);
  ctx.fill();
}
