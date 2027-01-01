const TAU = Math.PI * 2;
const PROF = [0, 0.6, 0.79, 0.91, 0.98, 1, 0.98, 0.92, 0.83, 0.71, 0.57, 0.42, 0.29, 0.2, 0.17];

export const KOI_KINDS = [
  ["#f3f0e8", "#e79a17", "#fbf7ec"],
  ["#e9a81f", "#c97b06", "#f6cf6a"],
  ["#f1f1ee", null, "#ffffff"],
  ["#eeb02a", "#fbf4df", "#f8dc8c"],
  ["#f5f1e6", "#f0ad1f", "#fff6df"]
] as const;

export function bodyProfile(u: number): number {
  if (u < 0.07) return 0.6 * Math.sqrt(u / 0.07);
  const x = u * 14;
  const i = Math.min(13, x | 0);
  return PROF[i] + (PROF[i + 1] - PROF[i]) * (x - i);
}

export function makeKoiSkin(kind: readonly [string, string | null, string]): HTMLCanvasElement {
  const length = 360;
  const width = length * 0.145;
  const canvas = document.createElement("canvas");
  canvas.width = length;
  canvas.height = Math.ceil(width * 2) + 4;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const mid = canvas.height / 2;
  ctx.beginPath();
  for (let i = 0; i <= 60; i += 1) ctx.lineTo((i / 60) * length, mid - bodyProfile(i / 60) * width);
  for (let i = 60; i >= 0; i -= 1) ctx.lineTo((i / 60) * length, mid + bodyProfile(i / 60) * width);
  ctx.clip();
  ctx.fillStyle = kind[0];
  ctx.fillRect(0, 0, length, canvas.height);
  paintPatches(ctx, kind[1], length, mid, width);
  paintScales(ctx, length, mid, width);
  paintVolume(ctx, length, mid, width, canvas.height);
  paintFace(ctx, length, mid, width);
  return canvas;
}

function paintPatches(ctx: CanvasRenderingContext2D, patch: string | null, length: number, mid: number, width: number): void {
  if (!patch) return;
  for (let n = 0; n < 5; n += 1) {
    const x = (0.08 + Math.random() * 0.77) * length;
    const y = mid + (Math.random() - 0.5) * 1.2 * width;
    const radius = (0.35 + Math.random() * 0.5) * width;
    ctx.fillStyle = patch;
    ctx.shadowColor = patch;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    for (let k = 0; k < 14; k += 1) {
      const angle = (k / 14) * TAU;
      const reach = radius * (0.6 + Math.random() * 0.65);
      ctx.lineTo(x + Math.cos(angle) * reach * 1.5, y + Math.sin(angle) * reach);
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function paintScales(ctx: CanvasRenderingContext2D, length: number, mid: number, width: number): void {
  const scale = 11;
  for (let col = 0, x = length * 0.24; x < length * 0.94; x += scale * 0.78, col += 1) {
    for (let y = mid - width + (col % 2) * scale / 2; y < mid + width + scale; y += scale) {
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "#6a450030";
      ctx.beginPath();
      ctx.arc(x, y, scale * 0.62, -1.25, 1.25);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff55";
      ctx.beginPath();
      ctx.arc(x - 1.8, y, scale * 0.62, -1, 1);
      ctx.stroke();
    }
  }
}

function paintVolume(ctx: CanvasRenderingContext2D, length: number, mid: number, width: number, height: number): void {
  const shade = ctx.createLinearGradient(0, mid - width, 0, mid + width);
  shade.addColorStop(0, "#321c00b0");
  shade.addColorStop(0.2, "#321c0040");
  shade.addColorStop(0.4, "#ffffff30");
  shade.addColorStop(0.5, "#ffffff08");
  shade.addColorStop(0.8, "#321c0038");
  shade.addColorStop(1, "#321c00b0");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, length, height);
  fillEllipse(ctx, length * 0.4, mid - width * 0.3, length * 0.24, width * 0.13, "#ffffff30");
  fillEllipse(ctx, length * 0.12, mid, length * 0.09, width * 0.38, "#ffffff30");
}

function paintFace(ctx: CanvasRenderingContext2D, length: number, mid: number, width: number): void {
  ctx.strokeStyle = "#5a3a0066";
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(length * 0.17, mid + side * width);
    ctx.quadraticCurveTo(length * 0.25, mid + side * width * 0.65, length * 0.205, mid + side * width * 0.22);
    ctx.stroke();
    fillEllipse(ctx, length * 0.085, mid + side * width * 0.5, 8, 7, "#d9a43a");
    fillEllipse(ctx, length * 0.083, mid + side * width * 0.52, 5.5, 5, "#0c0a08");
    fillEllipse(ctx, length * 0.078, mid + side * width * 0.52 - 2, 1.8, 1.8, "#fff");
    fillEllipse(ctx, length * 0.025, mid + side * width * 0.17, 2.5, 2, "#4a2c0899");
  }
}

function fillEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}
