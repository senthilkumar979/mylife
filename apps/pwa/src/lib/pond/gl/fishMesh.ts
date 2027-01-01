import type { KoiFish } from "@/lib/pond/koi";

const SEGMENTS = 16;

export interface KoiMesh {
  vertices: Float32Array;
  indices: Uint16Array;
}

export function buildKoiMesh(fish: KoiFish): KoiMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let index = 0; index <= SEGMENTS; index += 1) {
    const t = index / SEGMENTS;
    const point = spinePoint(fish, t);
    const half = widthAt(t) * fish.length;
    const nx = -Math.sin(fish.angle + point.bend);
    const ny = Math.cos(fish.angle + point.bend);
    vertices.push(point.x + nx * half, point.y + ny * half, 1 - t, 0);
    vertices.push(point.x - nx * half, point.y - ny * half, 1 - t, 1);
    if (index === SEGMENTS) continue;
    const base = index * 2;
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  addTail(vertices, indices, fish);
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

function spinePoint(fish: KoiFish, t: number): { x: number; y: number; bend: number } {
  const along = (0.48 - t) * fish.length;
  const bend = Math.sin(fish.phase - t * 5.2) * 0.28 * t;
  const angle = fish.angle + bend;
  return {
    x: fish.x + Math.cos(angle) * along,
    y: fish.y + Math.sin(angle) * along,
    bend
  };
}

function widthAt(t: number): number {
  if (t < 0.12) return 0.07 + t * 0.35;
  if (t < 0.55) return 0.13 - (t - 0.12) * 0.04;
  return Math.max(0.018, 0.112 - (t - 0.55) * 0.2);
}

function addTail(vertices: number[], indices: number[], fish: KoiFish): void {
  const tail = spinePoint(fish, 1);
  const angle = fish.angle + tail.bend;
  const wag = Math.sin(fish.phase) * 0.45;
  const backX = Math.cos(angle + Math.PI) ;
  const backY = Math.sin(angle + Math.PI);
  const sideX = -Math.sin(angle);
  const sideY = Math.cos(angle);
  const base = vertices.length / 4;
  const length = fish.length * 0.34;
  const spread = fish.length * 0.16;
  vertices.push(tail.x, tail.y, 0.18, 0.5);
  vertices.push(tail.x + backX * length + sideX * (spread + wag * 8), tail.y + backY * length + sideY * (spread + wag * 8), 0, 0);
  vertices.push(tail.x + backX * length - sideX * (spread - wag * 8), tail.y + backY * length - sideY * (spread - wag * 8), 0, 1);
  indices.push(base, base + 1, base + 2);
}
