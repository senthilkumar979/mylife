import { describe, expect, it } from "vitest";
import { greetingForHour } from "../../src/lib/greeting";

describe("greetingForHour", () => {
  it("returns morning, afternoon, and evening labels", () => {
    expect(greetingForHour(8)).toBe("Good morning");
    expect(greetingForHour(13)).toBe("Good afternoon");
    expect(greetingForHour(20)).toBe("Good evening");
  });
});
