import { KOI_KINDS, makeKoiSkin } from "@/lib/pond/live/skin";
import type { LiveFish, PondPoint } from "@/lib/pond/live/types";

const TAU = Math.PI * 2;

export function makeLiveFish(width: number, height: number, scale: number, index: number, x = Math.random() * width, y = Math.random() * height): LiveFish {
  const kind = KOI_KINDS[index % KOI_KINDS.length];
  return {
    len: (110 + Math.random() * 75) * scale,
    kind,
    tex: makeKoiSkin(kind),
    a: Math.random() * TAU,
    v: 0.5 + Math.random() * 0.35,
    ph: Math.random() * TAU,
    sp: Array.from({ length: 14 }, () => ({ x, y }))
  };
}

export function stepLiveFish(
  fish: LiveFish,
  width: number,
  height: number,
  scale: number,
  time: number,
  slow: number,
  food: PondPoint[],
  rings: Array<{ x: number; y: number; r: number }>,
  speedScale: number
): void {
  const head = fish.sp[0];
  let target: PondPoint | null = null;
  let best = 1e9;
  for (const pellet of food) {
    const distance = Math.hypot(pellet.x - head.x, pellet.y - head.y);
    if (distance < best) {
      best = distance;
      target = pellet;
    }
  }
  let want = fish.a + Math.sin(time * 0.4 + fish.ph) * 0.6;
  const margin = 60 * scale;
  if (head.x < margin || head.x > width - margin || head.y < margin || head.y > height - margin) {
    want = Math.atan2(height / 2 - head.y, width / 2 - head.x);
  }
  if (target) {
    want = Math.atan2(target.y - head.y, target.x - head.x);
    if (best < 14 * scale) {
      food.splice(food.indexOf(target), 1);
      rings.push({ x: head.x, y: head.y, r: 2 });
    }
  }
  const turn = Math.atan2(Math.sin(want - fish.a), Math.cos(want - fish.a));
  fish.a += turn * (target ? 0.05 : 0.015) * slow;
  const speed = fish.v * (target ? 2.4 : 1) * scale * slow * speedScale;
  head.x += Math.cos(fish.a) * speed;
  head.y += Math.sin(fish.a) * speed;
  fish.ph += speed * 0.09;
  const gap = fish.len / 13;
  for (let i = 1; i < 14; i += 1) {
    const prev = fish.sp[i - 1];
    const next = fish.sp[i];
    const angle = Math.atan2(next.y - prev.y || 0, next.x - prev.x || -Math.cos(fish.a));
    next.x = prev.x + Math.cos(angle) * gap;
    next.y = prev.y + Math.sin(angle) * gap;
  }
}
