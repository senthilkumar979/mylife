import type { LivePad, LiveWeatherBit } from "@/lib/pond/live/types";

const TAU = Math.PI * 2;

export interface LiveStorm {
  flash: number;
  bolt: Array<[number, number]> | null;
}

export function drawSnow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  time: number,
  slow: number,
  wind: number,
  bits: LiveWeatherBit[],
  pads: LivePad[]
): void {
  for (const pad of pads) {
    ctx.fillStyle = "#f4f9ffb0";
    ctx.beginPath();
    ctx.ellipse(pad.x - pad.r * 0.2, pad.y - pad.r * 0.25, pad.r * 0.55, pad.r * 0.38, -0.4, 0, TAU);
    ctx.fill();
  }
  for (const [x, y] of [[0, 0], [width, 0], [0, height], [width, height]] as const) haze(ctx, x, y, 190 * scale, "#f4f9ffcc");
  for (const bit of bits) {
    bit.y = (bit.y + bit.v * 1.1 * slow) % height;
    bit.x = (bit.x + (Math.sin(time + bit.p) * 0.6 + wind) * slow + width) % width;
    ctx.fillStyle = "#ffffffd0";
    ctx.beginPath();
    ctx.ellipse(bit.x, bit.y, bit.v * 2.4, bit.v * 2.4, 0, 0, TAU);
    ctx.fill();
  }
}

export function drawFog(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, fog: number, big: number): void {
  ctx.fillStyle = `rgba(208,222,222,${fog * 0.18})`;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 7; i += 1) {
    haze(ctx, drift(i, 9, time, width, big), ((i * 0.43) % 1) * height, big * 0.22, fog > 0.5 ? "#dbe6e666" : "#dbe6e622");
  }
}

export function drawStorm(ctx: CanvasRenderingContext2D, width: number, height: number, storm: LiveStorm): void {
  if (Math.random() < 0.004) {
    storm.flash = 1;
    let x = width * (0.15 + Math.random() * 0.7);
    let y = 0;
    storm.bolt = [[x, y]];
    while (y < height * 0.6) {
      x += (Math.random() - 0.5) * 80;
      y += 20 + Math.random() * 40;
      storm.bolt.push([x, y]);
    }
  }
  if (storm.flash <= 0.02) return;
  ctx.fillStyle = `rgba(225,235,255,${storm.flash * 0.45})`;
  ctx.fillRect(0, 0, width, height);
  if (storm.flash > 0.5 && storm.bolt) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [x, y] of storm.bolt) ctx.lineTo(x, y);
    ctx.stroke();
  }
  storm.flash *= 0.86;
}

export function drift(index: number, speed: number, time: number, width: number, big: number): number {
  return ((index * 0.29 * big + time * speed) % (width + big)) - big / 2;
}

export function haze(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, `${color.slice(0, 7)}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
