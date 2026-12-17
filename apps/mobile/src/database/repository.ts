import type { SQLiteDatabase } from "expo-sqlite";

export type QuickCaptureType = "idea" | "thought" | "quote" | "task" | "bookNote";
export type QuickCaptureStatus = "inbox" | "processed" | "archived";

export type QuickCapture = {
  id: string;
  content: string;
  type: QuickCaptureType;
  captured_at: string;
  status: QuickCaptureStatus;
};

export async function createQuickCapture(
  db: SQLiteDatabase,
  content: string,
  type: QuickCaptureType = "thought"
): Promise<QuickCapture> {
  const trimmedContent = content.trim();
  if (!trimmedContent) {
    throw new Error("Capture content cannot be empty.");
  }

  const idResult = await db.getFirstAsync<{ id: string }>(
    "SELECT lower(hex(randomblob(16))) AS id"
  );
  if (!idResult?.id) {
    throw new Error("Unable to generate a record identifier.");
  }

  const capture: QuickCapture = {
    id: idResult.id,
    content: trimmedContent,
    type,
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
  db: SQLiteDatabase,
  status: QuickCaptureStatus = "inbox"
): Promise<QuickCapture[]> {
  return db.getAllAsync<QuickCapture>(
    `SELECT id, content, type, captured_at, status
     FROM quick_captures
     WHERE status = ?
     ORDER BY captured_at DESC
     LIMIT 100`,
    status
  );
}

export async function updateQuickCaptureStatus(
  db: SQLiteDatabase,
  id: string,
  status: QuickCaptureStatus
): Promise<void> {
  await db.runAsync(
    "UPDATE quick_captures SET status = ? WHERE id = ?",
    status,
    id
  );
}
