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

  // Generate opaque IDs inside SQLite instead of relying on Math.random()
  // or platform-specific crypto availability in the React Native runtime.
  const idResult = await db.getFirstAsync<{ id: string }>(
    "SELECT lower(hex(randomblob(16))) AS id"
  );

  if (!idResult?.id) {
    throw new Error("Unable to generate a record identifier.");
  }

  const capture: QuickCapture = {
    id: idResult.id,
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
