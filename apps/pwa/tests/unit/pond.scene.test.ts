import { describe, expect, it } from "vitest";
import { isUsableCoordinate } from "../../src/lib/pond/location";
import { pondSkyForCode } from "../../src/lib/pond/live/sky";
import {
  conditionForCode,
  hourInTimeZone,
  phaseForHour,
  phaseForSun,
  seasonForMonth,
  weatherCaption,
  weatherForCode
} from "../../src/lib/pond/scene";

describe("pond scene", () => {
  it("maps local hours to dawn, day, dusk, and night", () => {
    expect(phaseForHour(6)).toBe("dawn");
    expect(phaseForHour(12)).toBe("day");
    expect(phaseForHour(18)).toBe("dusk");
    expect(phaseForHour(23)).toBe("night");
  });

  it("uses sunrise and sunset for the local day cycle", () => {
    const sunrise = Date.parse("2027-01-01T08:48:00Z");
    const sunset = Date.parse("2027-01-01T16:48:00Z");
    expect(phaseForSun(Date.parse("2027-01-01T08:10:00Z"), sunrise, sunset)).toBe("dawn");
    expect(phaseForSun(Date.parse("2027-01-01T12:00:00Z"), sunrise, sunset)).toBe("day");
    expect(phaseForSun(Date.parse("2027-01-01T16:20:00Z"), sunrise, sunset)).toBe("dusk");
    expect(phaseForSun(Date.parse("2027-01-01T22:00:00Z"), sunrise, sunset)).toBe("night");
  });

  it("maps WMO codes to pond weather", () => {
    expect(weatherForCode(0)).toBe("clear");
    expect(weatherForCode(3)).toBe("cloud");
    expect(weatherForCode(61)).toBe("rain");
    expect(weatherForCode(73)).toBe("snow");
    expect(conditionForCode(3)).toBe("Overcast");
  });

  it("maps live conditions to the pond sky effects", () => {
    expect(pondSkyForCode(0, 4)).toBe("sunny");
    expect(pondSkyForCode(2, 8)).toBe("breezy");
    expect(pondSkyForCode(3, 6)).toBe("cloudy");
    expect(pondSkyForCode(53, 5)).toBe("drizzle");
    expect(pondSkyForCode(61, 5)).toBe("rainy");
    expect(pondSkyForCode(95, 10)).toBe("storm");
    expect(pondSkyForCode(73, 4)).toBe("snowy");
    expect(pondSkyForCode(45, 2)).toBe("foggy");
    expect(pondSkyForCode(0, 32)).toBe("windy");
  });

  it("flips seasons in the southern hemisphere", () => {
    expect(seasonForMonth(0, 51)).toBe("winter");
    expect(seasonForMonth(0, -33)).toBe("summer");
  });

  it("formats a local weather caption", () => {
    expect(weatherCaption("Overcast", "Mol", 3.9)).toBe("Overcast in Mol · 4°");
    expect(hourInTimeZone(new Date("2027-01-01T22:00:00Z"), "Europe/Brussels")).toBe(23);
  });

  it("rejects null-island coordinates", () => {
    expect(isUsableCoordinate(0, 0)).toBe(false);
    expect(isUsableCoordinate(51.19, 5.12)).toBe(true);
  });
});
