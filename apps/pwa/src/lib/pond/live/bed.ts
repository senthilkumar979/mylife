const TAU = Math.PI * 2;

export function makePondBed(width: number, height: number, scale: number): HTMLCanvasElement {
  const bed = document.createElement("canvas");
  bed.width = Math.max(1, Math.round(width));
  bed.height = Math.max(1, Math.round(height));
  const ctx = bed.getContext("2d");
  if (!ctx) return bed;
  const water = ctx.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.45, Math.max(width, height) * 0.7);
  water.addColorStop(0, "#2f7466");
  water.addColorStop(1, "#082a2a");
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, width, height);
  const stones = Math.round((width * height) / 900);
  for (let i = 0; i < stones; i += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const radius = (4 + Math.random() * 12) * scale;
    const hue = 30 + Math.random() * 120;
    ellipse(ctx, x + 3, y + 4, radius, radius * 0.7, hue, "#0004");
    ellipse(ctx, x, y, radius, radius * 0.7, hue, `hsla(${hue},18%,${22 + Math.random() * 22}%,.4)`);
    ellipse(ctx, x - radius * 0.2, y - radius * 0.2, radius * 0.4, radius * 0.25, hue, "#ffffff12");
  }
  return bed;
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, hue: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, hue, 0, TAU);
  ctx.fill();
}
