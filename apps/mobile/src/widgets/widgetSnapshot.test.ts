import { describe, expect, it } from "vitest";
import {
  buildWidgetSnapshotsFromRows,
  filterRoutineItemsForConfiguration,
  nextLocalMidnightTimestamp,
  normalizeWidgetText,
  parseRoutineItems,
  truncateWidgetText
} from "./widgetSnapshot";
import {
  WIDGET_DEEP_LINKS,
  WIDGET_DEEP_LINK_PATHS,
  WIDGET_ROUTE_TABS,
  widgetTabForUrl
} from "./widgetDeepLinks";

describe("widgetSnapshot helpers", () => {
  it("normalizes whitespace and joins highlights with real newlines", () => {
    expect(normalizeWidgetText("  Walk\n\tmorn  ")).toBe("Walk morn");
    const snapshots = buildWidgetSnapshotsFromRows({
      routinesCompleted: 1,
      routinesTotal: 2,
      inboxCount: 0,
      nextReminder: null,
      routineRows: [
        { id: "a".repeat(32), name: "  Morning   walk  ", completed: 1, target: 1 },
        { id: "b".repeat(32), name: "Read", completed: 0, target: 2 }
      ],
      latestCapture: null
    });
    expect(snapshots.today.routineHighlights).toContain("\n");
    expect(snapshots.today.routineHighlights).not.toContain("\\n");
    expect(snapshots.today.nextReminder).toBe("No more reminders today");
    expect(snapshots.capture.latestCapture).toBe("Nothing in your inbox yet");
  });

  it("truncates long routine names and capture previews", () => {
    const longName = "A".repeat(80);
    expect(truncateWidgetText(longName, 32).endsWith("…")).toBe(true);
    expect(truncateWidgetText(longName, 32).length).toBe(32);
    const snapshots = buildWidgetSnapshotsFromRows({
      routinesCompleted: 0,
      routinesTotal: 1,
      inboxCount: 1,
      nextReminder: { local_time: "09:00", name: longName },
      routineRows: [{ id: "c".repeat(32), name: longName, completed: 0, target: 1 }],
      latestCapture: "x".repeat(150)
    });
    expect(snapshots.routine.routineItems).toContain("…");
    expect(snapshots.capture.latestCapture.endsWith("…")).toBe(true);
    expect(snapshots.capture.latestCapture.length).toBeLessThanOrEqual(100);
  });

  it("builds empty-database snapshot copy", () => {
    const snapshots = buildWidgetSnapshotsFromRows({
      routinesCompleted: 0,
      routinesTotal: 0,
      inboxCount: 0,
      nextReminder: null,
      routineRows: [],
      latestCapture: null
    });
    expect(snapshots.today.routineHighlights).toBe("No active routines yet");
    expect(JSON.parse(snapshots.routine.routineItems)).toEqual([]);
  });

  it("safe-parses malformed routineItems", () => {
    expect(parseRoutineItems("{not-json")).toEqual([]);
    expect(parseRoutineItems("null")).toEqual([]);
    expect(parseRoutineItems(JSON.stringify([{ id: "1", name: "Walk", completed: 1, target: 1 }]))).toEqual([
      { id: "1", name: "Walk", completed: 1, target: 1 }
    ]);
  });

  it("filters routine configuration for all vs single id", () => {
    const items = [
      { id: "1", name: "Walk", completed: 1, target: 1 },
      { id: "2", name: "Read", completed: 0, target: 2 },
      { id: "3", name: "Meditate", completed: 0, target: 1 }
    ];
    expect(filterRoutineItemsForConfiguration(items, "all", "systemMedium").visibleItems).toHaveLength(3);
    expect(filterRoutineItemsForConfiguration(items, null, "systemLarge").visibleItems).toHaveLength(3);
    expect(filterRoutineItemsForConfiguration(items, "2", "systemLarge").selectedRoutine?.name).toBe("Read");
    expect(filterRoutineItemsForConfiguration(items, "missing", "systemMedium").selectedRoutine).toBeUndefined();
  });

  it("schedules next local midnight after the current instant", () => {
    const from = new Date("2026-12-18T15:30:00");
    const midnight = nextLocalMidnightTimestamp(from);
    expect(midnight).toBeGreaterThan(from.getTime());
    expect(new Date(midnight).getHours()).toBe(0);
  });
});

describe("widgetDeepLinks", () => {
  it("maps deep links to the same tabs as App routing", () => {
    expect(WIDGET_DEEP_LINKS.today).toBe(`mylife://${WIDGET_DEEP_LINK_PATHS.today}`);
    expect(widgetTabForUrl(WIDGET_DEEP_LINKS.today)).toBe(WIDGET_ROUTE_TABS.today);
    expect(widgetTabForUrl(WIDGET_DEEP_LINKS.routines)).toBe("routines");
    expect(widgetTabForUrl(WIDGET_DEEP_LINKS.capture)).toBe("capture");
    expect(widgetTabForUrl("https://example.com")).toBeNull();
  });
});
