import { describe, expect, it } from "vitest";
import { createKoi, inPond, pondBounds, stepKoi } from "../../src/lib/pond/koi";
import { pondPalette } from "../../src/lib/pond/palette";

describe("pond motion", () => {
  it("keeps koi inside the pond while they swim", () => {
    const bounds = pondBounds(640, 360);
    const fish = createKoi(640, 360);
    for (const item of fish) {
      for (let step = 0; step < 80; step += 1) stepKoi(item, 0.05, bounds);
      expect(inPond(item.x, item.y, bounds, 1.05)).toBe(true);
    }
  });

  it("makes night water darker than day water", () => {
    expect(pondPalette("night", "clear", "winter").light).toBeLessThan(pondPalette("day", "clear", "winter").light);
  });
});
