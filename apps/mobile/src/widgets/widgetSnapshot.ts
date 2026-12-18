export const WIDGET_NAME_MAX_CHARS = 32;
export const WIDGET_CAPTURE_MAX_CHARS = 100;

export type WidgetRoutineItem = {
  id: string;
  name: string;
  completed: number;
  target: number;
};

export type TodayWidgetProps = {
  routinesCompleted: number;
  routinesTotal: number;
  routineHighlights: string;
  captureInboxCount: number;
  nextReminder: string;
};

export type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
  routineItems: string;
};

export type CaptureWidgetProps = {
  inboxCount: number;
  latestCapture: string;
};

export type WidgetSnapshots = {
  today: TodayWidgetProps;
  routine: RoutineWidgetProps;
  capture: CaptureWidgetProps;
  routineOptions: { name: string; value: string }[];
};

/** Collapse whitespace for single-line widget copy. */
export function normalizeWidgetText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function truncateWidgetText(value: string, maxChars: number): string {
  const normalized = normalizeWidgetText(value);
  if (normalized.length <= maxChars) return normalized;
  if (maxChars <= 1) return "…";
  return `${normalized.slice(0, Math.max(0, maxChars - 1))}…`;
}

export function parseRoutineItems(raw: string): WidgetRoutineItem[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap(item => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      if (typeof row.id !== "string" || typeof row.name !== "string") return [];
      const completed = typeof row.completed === "number" ? row.completed : 0;
      const target = typeof row.target === "number" ? row.target : 0;
      return [{
        id: row.id,
        name: row.name,
        completed: Number.isFinite(completed) ? completed : 0,
        target: Number.isFinite(target) ? target : 0
      }];
    });
  } catch {
    return [];
  }
}

export function filterRoutineItemsForConfiguration(
  items: WidgetRoutineItem[],
  routineId: string | null | undefined,
  family: "systemSmall" | "systemMedium" | "systemLarge" | string
): {
  selectedRoutine: WidgetRoutineItem | undefined;
  visibleItems: WidgetRoutineItem[];
} {
  const selectedId = routineId && routineId !== "all" ? routineId : undefined;
  const selectedRoutine = selectedId ? items.find(item => item.id === selectedId) : undefined;
  const limit = family === "systemLarge" ? 6 : family === "systemMedium" ? 4 : 0;
  const visibleItems = selectedRoutine
    ? [selectedRoutine]
    : limit > 0
      ? items.slice(0, limit)
      : [];
  return { selectedRoutine, visibleItems };
}

export function buildWidgetSnapshotsFromRows(input: {
  routinesCompleted: number;
  routinesTotal: number;
  inboxCount: number;
  nextReminder: { local_time: string; name: string } | null;
  routineRows: { id: string; name: string; completed: number; target: number }[];
  latestCapture: string | null;
}): WidgetSnapshots {
  const routineItems: WidgetRoutineItem[] = input.routineRows.map(routine => ({
    id: routine.id,
    name: truncateWidgetText(routine.name, WIDGET_NAME_MAX_CHARS),
    completed: Math.min(routine.completed, routine.target),
    target: routine.target
  }));

  const routineHighlights = routineItems.length > 0
    ? routineItems.slice(0, 6).map(routine => `${routine.name} · ${routine.completed}/${routine.target}`).join("\n")
    : "No active routines yet";

  const latestCaptureText = input.latestCapture
    ? truncateWidgetText(input.latestCapture, WIDGET_CAPTURE_MAX_CHARS)
    : "";

  const completed = input.routinesCompleted;
  const total = input.routinesTotal;
  const inboxCount = input.inboxCount;

  return {
    today: {
      routinesCompleted: completed,
      routinesTotal: total,
      routineHighlights,
      captureInboxCount: inboxCount,
      nextReminder: input.nextReminder
        ? `${input.nextReminder.local_time} · ${truncateWidgetText(input.nextReminder.name, WIDGET_NAME_MAX_CHARS)}`
        : "No more reminders today"
    },
    routine: {
      completed,
      total,
      highlights: routineHighlights,
      routineItems: JSON.stringify(routineItems)
    },
    capture: {
      inboxCount,
      latestCapture: latestCaptureText || "Nothing in your inbox yet"
    },
    routineOptions: [
      { name: "All routines", value: "all" },
      ...routineItems.map(routine => ({ name: routine.name, value: routine.id }))
    ]
  };
}

/** Milliseconds until local midnight (exclusive of now). */
export function nextLocalMidnightTimestamp(from = new Date()): number {
  const next = new Date(from);
  next.setHours(24, 0, 0, 0);
  return next.getTime();
}
