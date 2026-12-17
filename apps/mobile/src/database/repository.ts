import type { SQLiteDatabase } from "expo-sqlite";

export type QuickCapture = {
  id: string;
  content: string;
  type: "idea" | "thought" | "quote" | "task" | "bookNote";
  captured_at: string;
  status: "inbox" | "processed" | "archived";
};

export async function createQuickCapture(
  db: SQLiteDatabase,
  content: string
): Promise<QuickCapture> {
  const trimmedContent = content.trim();
  if (!trimmedContent) {
    throw new Error("Capture content cannot be empty.");
  }

  const capture: QuickCapture = {
    id: createId(),
    content: trimmedContent,
    type: "thought",
    captured_at: new Date().toISOString(),
    status: "inbox"
  };

  await db.runAsync(
    `INSERT INTO quick_captures
      (id, content, type, captured_at, status)
     VALUES (?, ?, ?, ?, ?)`,
    capture.id,
    capture.content,
    capture.type,
    capture.captured_at,
    capture.status
  );

  return capture;
}

export async function listQuickCaptures(
  db: SQLiteDatabase
): Promise<QuickCapture[]> {
  return db.getAllAsync<QuickCapture>(
    `SELECT id, content, type, captured_at, status
     FROM quick_captures
     WHERE status != 'archived'
     ORDER BY captured_at DESC
     LIMIT 20`
  );
}

function createId(): string {
  // UUID v4 using the platform crypto API when available.
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}