export function drawFinFan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  spread: number,
  color: string,
  fork: boolean,
  time: number
): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, length);
  gradient.addColorStop(0, `${color}e6`);
  gradient.addColorStop(0.55, `${color}99`);
  gradient.addColorStop(1, `${color}22`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(x, y);
  const tips: Array<[number, number]> = [];
  for (let i = 0; i <= 10; i += 1) {
    const u = (i / 10) * 2 - 1;
    const bearing = angle + u * spread + Math.sin(time * 3 + i * 0.6 + x * 0.01) * 0.05;
    const radius = length * (fork ? 0.62 + 0.38 * Math.abs(u) ** 1.3 : 1 - 0.3 * u * u);
    const tip: [number, number] = [x + Math.cos(bearing) * radius, y + Math.sin(bearing) * radius];
    tips.push(tip);
    ctx.lineTo(tip[0], tip[1]);
  }
  ctx.fill();
  ctx.strokeStyle = `${color}77`;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (const tip of tips) {
    ctx.moveTo(x, y);
    ctx.lineTo(tip[0], tip[1]);
  }
  ctx.stroke();
}
