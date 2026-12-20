import { describe, expect, it } from "vitest";
import { formatMinorUnits, parseMinorUnits } from "../../src/lib/money";

describe("money", () => {
  it("parses decimal amounts into minor units", () => {
    expect(parseMinorUnits("12.50")).toBe(1250);
    expect(parseMinorUnits("12,5")).toBe(1250);
    expect(parseMinorUnits("-1")).toBeNull();
  });
  it("formats EUR without mixing currencies", () => {
    expect(formatMinorUnits(1250, "EUR")).toContain("12");
  });
});
