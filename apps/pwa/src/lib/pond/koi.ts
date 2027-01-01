export interface PondBounds {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface KoiFish {
  x: number;
  y: number;
  angle: number;
  speed: number;
  length: number;
  variant: number;
  phase: number;
  wander: number;
}

export const KOI_VARIANT_COUNT = 6;

export function pondBounds(width: number, height: number): PondBounds {
  return { cx: width * 0.5, cy: height * 0.66, rx: width * 0.48, ry: height * 0.3 };
}

export function inPond(x: number, y: number, bounds: PondBounds, pad = 0.88): boolean {
  const insetX = bounds.rx * (1 - pad) + 18;
  const insetY = bounds.ry * (1 - pad) + 14;
  return x > bounds.cx - bounds.rx + insetX && x < bounds.cx + bounds.rx - insetX && y > bounds.cy - bounds.ry + insetY && y < bounds.cy + bounds.ry - insetY;
}

export function createKoi(width: number, height: number): KoiFish[] {
  const bounds = pondBounds(width, height);
  return Array.from({ length: KOI_VARIANT_COUNT }, (_, index) => {
    const angle = index * 1.17;
    const radius = 0.28 + (index % 3) * 0.14;
    return {
      x: bounds.cx + Math.cos(angle) * bounds.rx * radius,
      y: bounds.cy + Math.sin(angle) * bounds.ry * radius,
      angle: angle + Math.PI / 2,
      speed: 14 + (index % 3) * 4,
      length: Math.max(42, width * 0.052) + (index % 4) * 7,
      variant: index,
      phase: index * 0.9,
      wander: 0.4 + index * 0.13
    };
  });
}

export function stepKoi(fish: KoiFish, dt: number, bounds: PondBounds): void {
  fish.phase += dt * (3.2 + fish.speed * 0.04);
  fish.wander += dt * 0.35;
  fish.angle += Math.sin(fish.wander) * dt * 0.7;
  const nextX = fish.x + Math.cos(fish.angle) * fish.speed * dt;
  const nextY = fish.y + Math.sin(fish.angle) * fish.speed * dt;
  if (inPond(nextX, nextY, bounds)) {
    fish.x = nextX;
    fish.y = nextY;
    return;
  }
  const home = Math.atan2(bounds.cy - fish.y, bounds.cx - fish.x);
  fish.angle += shortestTurn(fish.angle, home) * Math.min(1, dt * 3.4);
}

function shortestTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
