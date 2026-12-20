export function todayLocalDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function formatLongDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-BE", { weekday: "long", day: "numeric", month: "long" }).format(now);
}

export function isoNow(): string {
  return new Date().toISOString();
}

export function monthKey(localDate: string): string {
  return localDate.slice(0, 7);
}

export function addDays(localDate: string, days: number): string {
  const date = new Date(`${localDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return todayLocalDate(date);
}

export function weekdayIndex(localDate: string): number {
  return new Date(`${localDate}T12:00:00`).getDay();
}

export function isDueTodayOrOverdue(dueDate: unknown, today = todayLocalDate()): boolean {
  return typeof dueDate === "string" && dueDate.length > 0 && dueDate <= today;
}
