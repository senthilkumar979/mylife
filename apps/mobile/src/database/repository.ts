import type { SQLiteDatabase } from "expo-sqlite";
import { afterWidgetSourceChange } from "../widgets/syncTodayWidget";

export type QuickCaptureType = "idea" | "thought" | "quote" | "task" | "bookNote";
export type QuickCaptureStatus = "inbox" | "processed" | "archived";

export type QuickCapture = {
  id: string;
  content: string;
  type: QuickCaptureType;
  captured_at: string;
  status: QuickCaptureStatus;
  converted_task_id?: string | null;
  converted_kind?: "task" | "note" | "readingIdea" | null;
};

export type RoutineInput = {
  name: string;
  description?: string | null;
  category?: string | null;
  dailyTarget?: number;
  startDate?: string | null;
  endDate?: string | null;
};

export type Routine = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  daily_target: number;
  is_active: number;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
};

export type RoutineScheduleInput = {
  localTime: string;
  weekdays: number[];
};

export type RoutineSchedule = {
  id: string;
  routine_id: string;
  local_time: string;
  weekdays_mask: number;
  created_at: string;
};

export type RoutineCompletion = {
  id: string;
  routine_id: string;
  local_date: string;
  completed_at: string;
  note: string | null;
  created_at: string;
};

async function createId(db: SQLiteDatabase): Promise<string> {
  const result = await db.getFirstAsync<{ id: string }>(
    "SELECT lower(hex(randomblob(16))) AS id"
  );
  if (!result?.id) throw new Error("Unable to generate a record identifier.");
  return result.id;
}

export async function createQuickCapture(
  db: SQLiteDatabase,
  content: string,
  type: QuickCaptureType = "thought"
): Promise<QuickCapture> {
  const trimmedContent = content.trim();
  if (!trimmedContent) throw new Error("Capture content cannot be empty.");

  const capture: QuickCapture = {
    id: await createId(db),
    content: trimmedContent,
    type,
    captured_at: new Date().toISOString(),
    status: "inbox"
  };

  await db.runAsync(
    `INSERT INTO quick_captures
      (id, content, type, captured_at, status)
     VALUES (?, ?, ?, ?, ?)`,
    capture.id, capture.content, capture.type, capture.captured_at, capture.status
  );
  afterWidgetSourceChange(db);
  return capture;
}

export async function listQuickCaptures(
  db: SQLiteDatabase,
  status: QuickCaptureStatus = "inbox"
): Promise<QuickCapture[]> {
  return db.getAllAsync<QuickCapture>(
    `SELECT id, content, type, captured_at, status, converted_task_id, converted_kind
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
  await db.runAsync("UPDATE quick_captures SET status = ? WHERE id = ?", status, id);
  afterWidgetSourceChange(db);
}

function validateLocalDate(value: string | null | undefined, field: string): void {
  if (value == null) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${field} must use YYYY-MM-DD format.`);
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`${field} must be a real calendar date.`);
  }
}

export async function createRoutine(
  db: SQLiteDatabase,
  input: RoutineInput
): Promise<Routine> {
  const name = input.name.trim();
  if (!name) throw new Error("Routine name cannot be empty.");
  const dailyTarget = input.dailyTarget ?? 1;
  if (!Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > 100) {
    throw new Error("Daily target must be an integer between 1 and 100.");
  }
  validateLocalDate(input.startDate, "Start date");
  validateLocalDate(input.endDate, "End date");
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    throw new Error("End date cannot be before start date.");
  }

  const now = new Date().toISOString();
  const routine: Routine = {
    id: await createId(db),
    name,
    description: input.description?.trim() || null,
    category: input.category?.trim() || null,
    daily_target: dailyTarget,
    is_active: 1,
    start_date: input.startDate ?? null,
    end_date: input.endDate ?? null,
    created_at: now,
    updated_at: now
  };

  await db.runAsync(
    `INSERT INTO routines
      (id, name, description, category, daily_target, is_active, start_date, end_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    routine.id, routine.name, routine.description, routine.category,
    routine.daily_target, routine.start_date, routine.end_date, now, now
  );
  afterWidgetSourceChange(db);
  return routine;
}

export async function listRoutines(
  db: SQLiteDatabase,
  includeInactive = false
): Promise<Routine[]> {
  return db.getAllAsync<Routine>(
    `SELECT * FROM routines
     ${includeInactive ? "" : "WHERE is_active = 1"}
     ORDER BY name COLLATE NOCASE ASC`
  );
}

export async function setRoutineActive(
  db: SQLiteDatabase,
  id: string,
  isActive: boolean
): Promise<void> {
  await db.runAsync(
    "UPDATE routines SET is_active = ?, updated_at = ? WHERE id = ?",
    isActive ? 1 : 0, new Date().toISOString(), id
  );
  afterWidgetSourceChange(db);
}

function weekdaysToMask(weekdays: number[]): number {
  if (!weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new Error("Select at least one valid weekday (0 = Sunday, 6 = Saturday).");
  }
  return [...new Set(weekdays)].reduce((mask, day) => mask | (1 << day), 0);
}

export async function addRoutineSchedule(
  db: SQLiteDatabase,
  routineId: string,
  input: RoutineScheduleInput
): Promise<RoutineSchedule> {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.localTime)) {
    throw new Error("Reminder time must use 24-hour HH:mm format.");
  }
  const id = await createId(db);
  const createdAt = new Date().toISOString();
  const weekdaysMask = weekdaysToMask(input.weekdays);

  await db.runAsync(
    `INSERT INTO routine_schedules
      (id, routine_id, local_time, weekdays_mask, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    id, routineId, input.localTime, weekdaysMask, createdAt
  );
  afterWidgetSourceChange(db);

  return {
    id, routine_id: routineId, local_time: input.localTime,
    weekdays_mask: weekdaysMask, created_at: createdAt
  };
}

export async function listRoutineSchedules(
  db: SQLiteDatabase,
  routineId: string
): Promise<RoutineSchedule[]> {
  return db.getAllAsync<RoutineSchedule>(
    "SELECT * FROM routine_schedules WHERE routine_id = ? ORDER BY local_time",
    routineId
  );
}

export async function recordRoutineCompletion(
  db: SQLiteDatabase,
  routineId: string,
  localDate: string,
  note?: string
): Promise<RoutineCompletion> {
  validateLocalDate(localDate, "Completion date");
  const now = new Date().toISOString();
  const completion: RoutineCompletion = {
    id: await createId(db),
    routine_id: routineId,
    local_date: localDate,
    completed_at: now,
    note: note?.trim() || null,
    created_at: now
  };

  await db.runAsync(
    `INSERT INTO routine_completions
      (id, routine_id, local_date, completed_at, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    completion.id, completion.routine_id, completion.local_date,
    completion.completed_at, completion.note, completion.created_at
  );
  afterWidgetSourceChange(db);
  return completion;
}

export async function getRoutineDailyProgress(
  db: SQLiteDatabase,
  routineId: string,
  localDate: string
): Promise<{ completed: number; target: number; isComplete: boolean }> {
  validateLocalDate(localDate, "Progress date");
  const [routine, count] = await Promise.all([
    db.getFirstAsync<{ daily_target: number }>(
      "SELECT daily_target FROM routines WHERE id = ?",
      routineId
    ),
    db.getFirstAsync<{ completed: number }>(
      "SELECT COUNT(*) AS completed FROM routine_completions WHERE routine_id = ? AND local_date = ?",
      routineId, localDate
    )
  ]);
  if (!routine) throw new Error("Routine not found.");
  const completed = count?.completed ?? 0;
  return {
    completed,
    target: routine.daily_target,
    isComplete: completed >= routine.daily_target
  };
}

export async function updateRoutine(
  db: SQLiteDatabase,
  id: string,
  input: RoutineInput
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Routine name cannot be empty.");
  const dailyTarget = input.dailyTarget ?? 1;
  if (!Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > 100) {
    throw new Error("Daily target must be an integer between 1 and 100.");
  }
  validateLocalDate(input.startDate, "Start date");
  validateLocalDate(input.endDate, "End date");
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    throw new Error("End date cannot be before start date.");
  }
  await db.runAsync(
    `UPDATE routines
     SET name = ?, description = ?, category = ?, daily_target = ?,
         start_date = ?, end_date = ?, updated_at = ?
     WHERE id = ?`,
    name, input.description?.trim() || null, input.category?.trim() || null,
    dailyTarget, input.startDate ?? null, input.endDate ?? null,
    new Date().toISOString(), id
  );
  afterWidgetSourceChange(db);
}


export type RoutineStreakStats = {
  currentStreak: number;
  bestStreak: number;
  lastCompletedDate: string | null;
};

function shiftLocalDate(localDate: string, offset: number): string {
  const [year, month, day] = localDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + offset));
  return date.toISOString().slice(0, 10);
}

export async function getRoutineStreakStats(
  db: SQLiteDatabase,
  routineId: string,
  today: string
): Promise<RoutineStreakStats> {
  validateLocalDate(today, "Streak date");
  const routine = await db.getFirstAsync<{
    daily_target: number;
    start_date: string | null;
    end_date: string | null;
  }>(
    "SELECT daily_target, start_date, end_date FROM routines WHERE id = ?",
    routineId
  );
  if (!routine) throw new Error("Routine not found.");

  const rows = await db.getAllAsync<{ local_date: string; completed: number }>(
    `SELECT local_date, COUNT(*) AS completed
     FROM routine_completions
     WHERE routine_id = ? AND local_date <= ?
     GROUP BY local_date
     ORDER BY local_date ASC`,
    routineId, today
  );
  const eligibleRows = rows.filter(row =>
    (!routine.start_date || row.local_date >= routine.start_date) &&
    (!routine.end_date || row.local_date <= routine.end_date)
  );
  const completedDates = new Set(
    eligibleRows.filter(row => row.completed >= routine.daily_target).map(row => row.local_date)
  );

  let bestStreak = 0;
  let runningStreak = 0;
  let previousDate: string | null = null;
  for (const row of eligibleRows) {
    if (row.completed < routine.daily_target) {
      runningStreak = 0;
      previousDate = row.local_date;
      continue;
    }
    const consecutive = previousDate != null &&
      shiftLocalDate(previousDate, 1) === row.local_date;
    runningStreak = consecutive ? runningStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, runningStreak);
    previousDate = row.local_date;
  }

  const withinRoutineDates =
    (!routine.start_date || today >= routine.start_date) &&
    (!routine.end_date || today <= routine.end_date);
  const anchorDate = completedDates.has(today) ? today : shiftLocalDate(today, -1);
  let currentStreak = 0;
  if (withinRoutineDates && (!routine.end_date || anchorDate <= routine.end_date)) {
    let cursor = anchorDate;
    while (completedDates.has(cursor)) {
      currentStreak += 1;
      cursor = shiftLocalDate(cursor, -1);
    }
  }

  const lastCompletedDate = [...eligibleRows].reverse()
    .find(row => row.completed >= routine.daily_target)?.local_date ?? null;

  return { currentStreak, bestStreak, lastCompletedDate };
}

export async function updateRoutineSchedule(
  db: SQLiteDatabase,
  scheduleId: string,
  input: RoutineScheduleInput
): Promise<void> {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.localTime)) {
    throw new Error("Reminder time must use 24-hour HH:mm format.");
  }
  const weekdaysMask = weekdaysToMask(input.weekdays);
  const result = await db.runAsync(
    "UPDATE routine_schedules SET local_time = ?, weekdays_mask = ? WHERE id = ?",
    input.localTime, weekdaysMask, scheduleId
  );
  if (result.changes === 0) throw new Error("Reminder schedule not found.");
  afterWidgetSourceChange(db);
}

export async function deleteRoutineSchedule(
  db: SQLiteDatabase,
  scheduleId: string
): Promise<void> {
  await db.runAsync("DELETE FROM routine_schedules WHERE id = ?", scheduleId);
  afterWidgetSourceChange(db);
}


export type BookStatus = "to_read" | "reading" | "completed" | "paused";
export type BookInput = {
  title: string;
  author?: string | null;
  totalPages?: number | null;
  genre?: string | null;
  language?: string | null;
  isbn?: string | null;
};
export type Book = {
  id: string;
  title: string;
  author: string | null;
  total_pages: number | null;
  current_page: number;
  genre: string | null;
  language: string | null;
  isbn: string | null;
  cover_path: string | null;
  status: BookStatus;
  rating: number | null;
  started_on: string | null;
  completed_on: string | null;
  created_at: string;
  updated_at: string;
};
export type ReadingSessionInput = {
  endPage: number;
  durationMinutes?: number | null;
  note?: string | null;
  sessionDate?: string;
};
export type ReadingSession = {
  id: string;
  book_id: string;
  session_date: string;
  start_page: number | null;
  end_page: number | null;
  pages_read: number;
  duration_minutes: number | null;
  note: string | null;
  created_at: string;
};
export type BookJournalType = "note" | "quote" | "character" | "lesson" | "observation" | "summary";
export type BookJournalEntry = {
  id: string;
  book_id: string;
  type: BookJournalType;
  content: string;
  page_reference: string | null;
  created_at: string;
  updated_at: string;
};

function currentLocalDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export async function createBook(db: SQLiteDatabase, input: BookInput): Promise<Book> {
  const title = input.title.trim();
  if (!title) throw new Error("Book title cannot be empty.");
  const totalPages = input.totalPages ?? null;
  if (totalPages !== null && (!Number.isInteger(totalPages) || totalPages < 1)) {
    throw new Error("Total pages must be a positive whole number.");
  }
  const now = new Date().toISOString();
  const book: Book = {
    id: await createId(db), title, author: input.author?.trim() || null,
    total_pages: totalPages, current_page: 0, genre: input.genre?.trim() || null,
    language: input.language?.trim() || null, isbn: input.isbn?.trim() || null,
    cover_path: null,
    status: "to_read", rating: null, started_on: null, completed_on: null,
    created_at: now, updated_at: now
  };
  await db.runAsync(
    `INSERT INTO books
      (id, title, author, total_pages, current_page, genre, language, isbn, cover_path, status, rating, started_on, completed_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, NULL, 'to_read', NULL, NULL, NULL, ?, ?)`,
    book.id, book.title, book.author, book.total_pages, book.genre, book.language, book.isbn, now, now
  );
  return book;
}

export async function listBooks(db: SQLiteDatabase, status?: BookStatus): Promise<Book[]> {
  if (status) {
    return db.getAllAsync<Book>(
      "SELECT * FROM books WHERE status = ? ORDER BY updated_at DESC",
      status
    );
  }
  return db.getAllAsync<Book>("SELECT * FROM books ORDER BY updated_at DESC");
}

export async function setBookCoverPath(db: SQLiteDatabase, bookId: string, coverPath: string | null): Promise<void> {
  const result = await db.runAsync("UPDATE books SET cover_path = ?, updated_at = ? WHERE id = ?", coverPath, new Date().toISOString(), bookId);
  if (result.changes === 0) throw new Error("Book not found.");
}

export async function updateBookStatus(
  db: SQLiteDatabase, bookId: string, status: BookStatus, rating?: number | null
): Promise<void> {
  if (rating != null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    throw new Error("Rating must be between 1 and 5.");
  }
  const now = new Date().toISOString();
  const date = currentLocalDate();
  await db.runAsync(
    `UPDATE books SET status = ?, rating = COALESCE(?, rating),
      started_on = CASE WHEN ? = 'reading' AND started_on IS NULL THEN ? ELSE started_on END,
      completed_on = CASE WHEN ? = 'completed' THEN ? WHEN ? != 'completed' THEN NULL ELSE completed_on END,
      updated_at = ? WHERE id = ?`,
    status, rating ?? null, status, date, status, date, status, now, bookId
  );
}

export async function recordReadingSession(
  db: SQLiteDatabase, bookId: string, input: ReadingSessionInput
): Promise<ReadingSession> {
  const book = await db.getFirstAsync<Book>("SELECT * FROM books WHERE id = ?", bookId);
  if (!book) throw new Error("Book not found.");
  if (!Number.isInteger(input.endPage) || input.endPage < 0) {
    throw new Error("Current page must be a non-negative whole number.");
  }
  if (input.endPage < book.current_page) {
    throw new Error("Reading progress cannot move backwards. Page corrections are not supported yet.");
  }
  if (book.total_pages != null && input.endPage > book.total_pages) {
    throw new Error("Current page cannot exceed the book's total pages.");
  }
  if (input.durationMinutes != null &&
      (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 0)) {
    throw new Error("Duration must be a non-negative whole number.");
  }
  const sessionDate = input.sessionDate ?? currentLocalDate();
  validateLocalDate(sessionDate, "Reading session date");
  const latestSession = await db.getFirstAsync<{ session_date: string }>(
    "SELECT session_date FROM reading_sessions WHERE book_id = ? ORDER BY session_date DESC, created_at DESC, id DESC LIMIT 1",
    bookId
  );
  if (latestSession && sessionDate < latestSession.session_date) {
    throw new Error("New reading sessions cannot be backdated before the latest session. Edit the existing session to correct its date.");
  }
  const pagesRead = Math.max(0, input.endPage - book.current_page);
  const now = new Date().toISOString();
  const session: ReadingSession = {
    id: await createId(db), book_id: bookId, session_date: sessionDate,
    start_page: book.current_page, end_page: input.endPage, pages_read: pagesRead,
    duration_minutes: input.durationMinutes ?? null, note: input.note?.trim() || null,
    created_at: now
  };
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO reading_sessions
       (id, book_id, session_date, start_page, end_page, pages_read, duration_minutes, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      session.id, session.book_id, session.session_date, session.start_page,
      session.end_page, session.pages_read, session.duration_minutes, session.note, now
    );
    const completed = book.total_pages != null && input.endPage === book.total_pages;
    await db.runAsync(
      `UPDATE books SET current_page = ?, status = ?, 
       started_on = COALESCE(started_on, ?), completed_on = ?, updated_at = ? WHERE id = ?`,
      input.endPage, completed ? "completed" : "reading",
      sessionDate, completed ? sessionDate : null, now, bookId
    );
  });
  return session;
}

async function rebuildBookProgressFromSessions(db: SQLiteDatabase, bookId: string): Promise<void> {
  const book = await db.getFirstAsync<Book>("SELECT * FROM books WHERE id = ?", bookId);
  if (!book) throw new Error("Book not found.");
  const rows = await db.getAllAsync<ReadingSession>(
    "SELECT * FROM reading_sessions WHERE book_id = ? ORDER BY session_date ASC, created_at ASC, id ASC",
    bookId
  );
  let previousPage = 0;
  for (const row of rows) {
    if (row.end_page == null || row.end_page < previousPage) {
      throw new Error("This change would make the reading history inconsistent. Adjust the later sessions first.");
    }
    const pagesRead = row.end_page - previousPage;
    await db.runAsync(
      "UPDATE reading_sessions SET start_page = ?, pages_read = ? WHERE id = ?",
      previousPage, pagesRead, row.id
    );
    previousPage = row.end_page;
  }
  const last = rows.length ? rows[rows.length - 1] : null;
  const currentPage = last?.end_page ?? 0;
  const completed = book.total_pages != null && currentPage >= book.total_pages;
  const status = rows.length ? (completed ? "completed" : "reading") : "to_read";
  const firstDate = rows[0]?.session_date ?? null;
  const lastDate = completed ? last?.session_date ?? null : null;
  await db.runAsync(
    "UPDATE books SET current_page = ?, status = ?, started_on = ?, completed_on = ?, updated_at = ? WHERE id = ?",
    currentPage, status, firstDate, lastDate, new Date().toISOString(), bookId
  );
}

export type UpdateReadingSessionInput = {
  endPage: number;
  sessionDate: string;
  durationMinutes?: number | null;
  note?: string | null;
};

export async function updateReadingSession(
  db: SQLiteDatabase, sessionId: string, input: UpdateReadingSessionInput
): Promise<void> {
  if (!Number.isInteger(input.endPage) || input.endPage < 0) {
    throw new Error("Current page must be a non-negative whole number.");
  }
  if (input.durationMinutes != null &&
      (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 0)) {
    throw new Error("Duration must be a non-negative whole number.");
  }
  validateLocalDate(input.sessionDate, "Reading session date");
  await db.withTransactionAsync(async () => {
    const session = await db.getFirstAsync<ReadingSession>(
      "SELECT * FROM reading_sessions WHERE id = ?", sessionId
    );
    if (!session) throw new Error("Reading session not found.");
    const book = await db.getFirstAsync<Book>(
      "SELECT * FROM books WHERE id = ?", session.book_id
    );
    if (!book) throw new Error("Book not found.");
    if (book.total_pages != null && input.endPage > book.total_pages) {
      throw new Error("Current page cannot exceed the book's total pages.");
    }
    await db.runAsync(
      "UPDATE reading_sessions SET end_page = ?, session_date = ?, duration_minutes = ?, note = ? WHERE id = ?",
      input.endPage, input.sessionDate, input.durationMinutes ?? null,
      input.note?.trim() || null, sessionId
    );
    await rebuildBookProgressFromSessions(db, session.book_id);
  });
}

export async function deleteReadingSession(
  db: SQLiteDatabase, sessionId: string
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const session = await db.getFirstAsync<ReadingSession>(
      "SELECT * FROM reading_sessions WHERE id = ?", sessionId
    );
    if (!session) throw new Error("Reading session not found.");
    await db.runAsync("DELETE FROM reading_sessions WHERE id = ?", sessionId);
    await rebuildBookProgressFromSessions(db, session.book_id);
  });
}

export async function listReadingSessions(db: SQLiteDatabase, bookId: string): Promise<ReadingSession[]> {
  return db.getAllAsync<ReadingSession>(
    "SELECT * FROM reading_sessions WHERE book_id = ? ORDER BY session_date DESC, created_at DESC",
    bookId
  );
}

export async function addBookJournalEntry(
  db: SQLiteDatabase, bookId: string, type: BookJournalType, content: string, pageReference?: string | null
): Promise<BookJournalEntry> {
  const trimmed = content.trim();
  if (!trimmed) throw new Error("Journal content cannot be empty.");
  const exists = await db.getFirstAsync<{ id: string }>("SELECT id FROM books WHERE id = ?", bookId);
  if (!exists) throw new Error("Book not found.");
  const now = new Date().toISOString();
  const entry: BookJournalEntry = {
    id: await createId(db), book_id: bookId, type, content: trimmed,
    page_reference: pageReference?.trim() || null, created_at: now, updated_at: now
  };
  await db.runAsync(
    `INSERT INTO book_journal_entries (id, book_id, type, content, page_reference, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    entry.id, entry.book_id, entry.type, entry.content, entry.page_reference, now, now
  );
  return entry;
}

export async function updateBookJournalEntry(
  db: SQLiteDatabase, entryId: string, type: BookJournalType, content: string, pageReference?: string | null
): Promise<void> {
  const trimmed = content.trim();
  if (!trimmed) throw new Error("Journal content cannot be empty.");
  const result = await db.runAsync(
    "UPDATE book_journal_entries SET type = ?, content = ?, page_reference = ?, updated_at = ? WHERE id = ?",
    type, trimmed, pageReference?.trim() || null, new Date().toISOString(), entryId
  );
  if (result.changes === 0) throw new Error("Journal entry not found.");
}

export async function deleteBookJournalEntry(db: SQLiteDatabase, entryId: string): Promise<void> {
  const result = await db.runAsync("DELETE FROM book_journal_entries WHERE id = ?", entryId);
  if (result.changes === 0) throw new Error("Journal entry not found.");
}

export async function listBookJournalEntries(db: SQLiteDatabase, bookId: string): Promise<BookJournalEntry[]> {
  return db.getAllAsync<BookJournalEntry>(
    "SELECT * FROM book_journal_entries WHERE book_id = ? ORDER BY created_at DESC",
    bookId
  );
}



export type BookUpdateInput = BookInput & {
  rating?: number | null;
  status: BookStatus;
};

export async function updateBook(
  db: SQLiteDatabase, bookId: string, input: BookUpdateInput
): Promise<void> {
  const title = input.title.trim();
  if (!title) throw new Error("Book title cannot be empty.");
  const existing = await db.getFirstAsync<Book>("SELECT * FROM books WHERE id = ?", bookId);
  if (!existing) throw new Error("Book not found.");
  const totalPages = input.totalPages ?? null;
  if (totalPages !== null && (!Number.isInteger(totalPages) || totalPages < 1)) {
    throw new Error("Total pages must be a positive whole number.");
  }
  if (totalPages !== null && totalPages < existing.current_page) {
    throw new Error("Total pages cannot be less than the current reading page.");
  }
  if (input.rating != null && (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)) {
    throw new Error("Rating must be between 1 and 5.");
  }
  const now = new Date().toISOString();
  const today = currentLocalDate();
  await db.runAsync(
    `UPDATE books SET title = ?, author = ?, total_pages = ?, genre = ?,
      language = ?, isbn = ?, status = ?, rating = ?,
      started_on = CASE WHEN ? IN ('reading', 'completed') THEN COALESCE(started_on, ?) ELSE started_on END,
      completed_on = CASE WHEN ? = 'completed' THEN COALESCE(completed_on, ?) ELSE NULL END,
      updated_at = ?
      WHERE id = ?`,
    title, input.author?.trim() || null, totalPages, input.genre?.trim() || null,
    input.language?.trim() || null, input.isbn?.trim() || null,
    input.status, input.rating ?? null, input.status, today,
    input.status, today, now, bookId
  );
}

export async function deleteBook(db: SQLiteDatabase, bookId: string): Promise<void> {
  const result = await db.runAsync("DELETE FROM books WHERE id = ?", bookId);
  if (result.changes === 0) throw new Error("Book not found.");
}



export type ReadingMonthInsight = {
  month: string;
  pagesRead: number;
  minutesRead: number;
  sessions: number;
};

export type ReadingInsights = {
  totalBooks: number;
  currentlyReading: number;
  completedBooks: number;
  pagesThisMonth: number;
  minutesThisMonth: number;
  pagesThisYear: number;
  minutesThisYear: number;
  months: ReadingMonthInsight[];
};

export async function getReadingInsights(
  db: SQLiteDatabase,
  today: string = currentLocalDate()
): Promise<ReadingInsights> {
  validateLocalDate(today, "Insights date");
  const year = today.slice(0, 4);
  const monthStart = today.slice(0, 7) + "-01";
  const yearStart = year + "-01-01";
  const [bookCounts, monthTotals, yearTotals, monthlyRows] = await Promise.all([
    db.getFirstAsync<{ total: number; reading: number; completed: number }>(
      `SELECT COUNT(*) AS total,
        SUM(CASE WHEN status = 'reading' THEN 1 ELSE 0 END) AS reading,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed
       FROM books`
    ),
    db.getFirstAsync<{ pages: number; minutes: number }>(
      `SELECT COALESCE(SUM(pages_read), 0) AS pages,
        COALESCE(SUM(duration_minutes), 0) AS minutes
       FROM reading_sessions WHERE session_date >= ? AND session_date <= ?`,
      monthStart, today
    ),
    db.getFirstAsync<{ pages: number; minutes: number }>(
      `SELECT COALESCE(SUM(pages_read), 0) AS pages,
        COALESCE(SUM(duration_minutes), 0) AS minutes
       FROM reading_sessions WHERE session_date >= ? AND session_date <= ?`,
      yearStart, today
    ),
    db.getAllAsync<{ month: string; pages: number; minutes: number; sessions: number }>(
      `SELECT substr(session_date, 1, 7) AS month,
        COALESCE(SUM(pages_read), 0) AS pages,
        COALESCE(SUM(duration_minutes), 0) AS minutes,
        COUNT(*) AS sessions
       FROM reading_sessions
       WHERE session_date >= ? AND session_date <= ?
       GROUP BY substr(session_date, 1, 7)
       ORDER BY month ASC`,
      (() => {
        const [y, m] = today.split("-").map(Number);
        const start = new Date(Date.UTC(y, m - 6, 1));
        return start.toISOString().slice(0, 10);
      })(),
      today
    )
  ]);
  return {
    totalBooks: bookCounts?.total ?? 0,
    currentlyReading: bookCounts?.reading ?? 0,
    completedBooks: bookCounts?.completed ?? 0,
    pagesThisMonth: monthTotals?.pages ?? 0,
    minutesThisMonth: monthTotals?.minutes ?? 0,
    pagesThisYear: yearTotals?.pages ?? 0,
    minutesThisYear: yearTotals?.minutes ?? 0,
    months: Array.from({ length: 6 }, (_, index) => {
      const [currentYear, currentMonth] = today.split("-").map(Number);
      const date = new Date(Date.UTC(currentYear, currentMonth - 1 - (5 - index), 1));
      const key = date.toISOString().slice(0, 7);
      const row = monthlyRows.find(item => item.month === key);
      return {
        month: key, pagesRead: row?.pages ?? 0,
        minutesRead: row?.minutes ?? 0, sessions: row?.sessions ?? 0
      };
    })
  };
}


export type ReadingGoalProgress = {
  weeklyTargetPages: number;
  pagesThisWeek: number;
  weekStartsOn: string;
  weekEndsOn: string;
};

export async function getReadingGoalProgress(
  db: SQLiteDatabase,
  today: string = currentLocalDate()
): Promise<ReadingGoalProgress> {
  validateLocalDate(today, "Reading goal date");
  const [year, month, day] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() - ((weekday + 6) % 7));
  const weekStartsOn = date.toISOString().slice(0, 10);
  const total = await db.getFirstAsync<{ pages: number }>(
    "SELECT COALESCE(SUM(pages_read), 0) AS pages FROM reading_sessions WHERE session_date >= ? AND session_date <= ?",
    weekStartsOn, today
  );
  const targetRow = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = 'reading_weekly_target_pages'"
  );
  const parsed = Number(targetRow?.value ?? 100);
  return {
    weeklyTargetPages: Number.isInteger(parsed) && parsed >= 1 && parsed <= 10000 ? parsed : 100,
    pagesThisWeek: total?.pages ?? 0,
    weekStartsOn,
    weekEndsOn: today
  };
}

export async function setReadingWeeklyTarget(
  db: SQLiteDatabase, targetPages: number
): Promise<void> {
  if (!Number.isInteger(targetPages) || targetPages < 1 || targetPages > 10000) {
    throw new Error("Weekly reading target must be between 1 and 10,000 pages.");
  }
  await db.runAsync(
    "INSERT INTO app_meta (key, value) VALUES ('reading_weekly_target_pages', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    String(targetPages)
  );
}


export type ExpenseType = "income" | "expense";
export type ExpenseCurrency = "EUR" | "INR";
export type ExpenseCategory = {
  id: string;
  name: string;
  type: ExpenseType;
  is_builtin: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
};
export type ExpenseCategoryInput = { name: string; type: ExpenseType };
export type ExpenseTransaction = {
  id: string;
  type: ExpenseType;
  amount_minor: number;
  currency: ExpenseCurrency;
  category_id: string | null;
  description: string | null;
  occurred_on: string;
  created_at: string;
  updated_at: string;
};
export type ExpenseTransactionInput = {
  type: ExpenseType;
  amountMinor: number;
  currency: ExpenseCurrency;
  categoryId?: string | null;
  description?: string | null;
  occurredOn?: string;
};

export async function createExpenseCategory(
  db: SQLiteDatabase, input: ExpenseCategoryInput
): Promise<ExpenseCategory> {
  const name = input.name.trim();
  if (!name) throw new Error("Category name cannot be empty.");
  const now = new Date().toISOString();
  const category: ExpenseCategory = {
    id: await createId(db), name, type: input.type, is_builtin: 0,
    is_archived: 0, created_at: now, updated_at: now
  };
  await db.runAsync(
    "INSERT INTO expense_categories (id, name, type, is_builtin, is_archived, created_at, updated_at) VALUES (?, ?, ?, 0, 0, ?, ?)",
    category.id, category.name, category.type, now, now
  );
  return category;
}

export async function listExpenseCategories(
  db: SQLiteDatabase, type?: ExpenseType, includeArchived = false
): Promise<ExpenseCategory[]> {
  const clauses: string[] = [];
  const args: (string | number)[] = [];
  if (type) { clauses.push("type = ?"); args.push(type); }
  if (!includeArchived) clauses.push("is_archived = 0");
  return db.getAllAsync<ExpenseCategory>(
    `SELECT * FROM expense_categories ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""}
     ORDER BY is_builtin DESC, name COLLATE NOCASE ASC`,
    ...args
  );
}

export async function archiveExpenseCategory(
  db: SQLiteDatabase, categoryId: string
): Promise<void> {
  const result = await db.runAsync(
    "UPDATE expense_categories SET is_archived = 1, updated_at = ? WHERE id = ? AND is_builtin = 0",
    new Date().toISOString(), categoryId
  );
  if (result.changes === 0) throw new Error("Custom category not found or cannot be archived.");
}

export async function createExpenseTransaction(
  db: SQLiteDatabase, input: ExpenseTransactionInput
): Promise<ExpenseTransaction> {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Amount must be a positive value in minor currency units.");
  }
  const occurredOn = input.occurredOn ?? currentLocalDate();
  validateLocalDate(occurredOn, "Transaction date");
  if (input.categoryId) {
    const category = await db.getFirstAsync<{ type: ExpenseType; is_archived: number }>(
      "SELECT type, is_archived FROM expense_categories WHERE id = ?",
      input.categoryId
    );
    if (!category || category.is_archived || category.type !== input.type) {
      throw new Error("Choose an active category that matches the transaction type.");
    }
  }
  const now = new Date().toISOString();
  const transaction: ExpenseTransaction = {
    id: await createId(db), type: input.type, amount_minor: input.amountMinor,
    currency: input.currency, category_id: input.categoryId ?? null,
    description: input.description?.trim() || null, occurred_on: occurredOn,
    created_at: now, updated_at: now
  };
  await db.runAsync(
    `INSERT INTO expense_transactions
      (id, type, amount_minor, currency, category_id, description, occurred_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    transaction.id, transaction.type, transaction.amount_minor, transaction.currency,
    transaction.category_id, transaction.description, transaction.occurred_on, now, now
  );
  return transaction;
}

export async function listExpenseTransactions(
  db: SQLiteDatabase, options: { type?: ExpenseType; currency?: ExpenseCurrency; startDate?: string; endDate?: string; limit?: number } = {}
): Promise<ExpenseTransaction[]> {
  const limit = options.limit ?? 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error("Transaction limit must be between 1 and 1,000.");
  }
  const clauses: string[] = [];
  const args: (string | number)[] = [];
  if (options.type) { clauses.push("type = ?"); args.push(options.type); }
  if (options.currency) { clauses.push("currency = ?"); args.push(options.currency); }
  if (options.startDate) { validateLocalDate(options.startDate, "Start date"); clauses.push("occurred_on >= ?"); args.push(options.startDate); }
  if (options.endDate) { validateLocalDate(options.endDate, "End date"); clauses.push("occurred_on <= ?"); args.push(options.endDate); }
  if (options.startDate && options.endDate && options.endDate < options.startDate) {
    throw new Error("End date cannot be before start date.");
  }
  args.push(limit);
  return db.getAllAsync<ExpenseTransaction>(
    `SELECT * FROM expense_transactions
     ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""}
     ORDER BY occurred_on DESC, created_at DESC LIMIT ?`,
    ...args
  );
}

export async function updateExpenseTransaction(
  db: SQLiteDatabase, transactionId: string, input: ExpenseTransactionInput
): Promise<void> {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Amount must be a positive value in minor currency units.");
  }
  const occurredOn = input.occurredOn ?? currentLocalDate();
  validateLocalDate(occurredOn, "Transaction date");
  if (input.categoryId) {
    const category = await db.getFirstAsync<{ type: ExpenseType; is_archived: number }>(
      "SELECT type, is_archived FROM expense_categories WHERE id = ?",
      input.categoryId
    );
    if (!category || category.type !== input.type || category.is_archived) {
      throw new Error("Choose an active category that matches the transaction type.");
    }
  }
  const result = await db.runAsync(
    `UPDATE expense_transactions
     SET type = ?, amount_minor = ?, currency = ?, category_id = ?,
         description = ?, occurred_on = ?, updated_at = ?
     WHERE id = ?`,
    input.type, input.amountMinor, input.currency, input.categoryId ?? null,
    input.description?.trim() || null, occurredOn, new Date().toISOString(), transactionId
  );
  if (result.changes === 0) throw new Error("Expense transaction not found.");
}

export async function deleteExpenseTransaction(
  db: SQLiteDatabase, transactionId: string
): Promise<void> {
  const result = await db.runAsync("DELETE FROM expense_transactions WHERE id = ?", transactionId);
  if (result.changes === 0) throw new Error("Expense transaction not found.");
}

export type ExpensePeriodSummary = {
  type: ExpenseType;
  currency: ExpenseCurrency;
  totalMinor: number;
  transactionCount: number;
};



export type ExpenseBudget = {
  id: string;
  category_id: string;
  category_name: string;
  currency: ExpenseCurrency;
  month: string;
  amount_minor: number;
  spent_minor: number;
  created_at: string;
  updated_at: string;
};

export async function upsertExpenseBudget(
  db: SQLiteDatabase,
  input: { categoryId: string; currency: ExpenseCurrency; month: string; amountMinor: number }
): Promise<void> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) {
    throw new Error("Budget month must use YYYY-MM format.");
  }
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Budget amount must be a positive value in minor currency units.");
  }
  const category = await db.getFirstAsync<{ type: ExpenseType; is_archived: number }>(
    "SELECT type, is_archived FROM expense_categories WHERE id = ?",
    input.categoryId
  );
  if (!category || category.type !== "expense" || category.is_archived) {
    throw new Error("Choose an active expense category for the budget.");
  }
  const now = new Date().toISOString();
  const existing = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM expense_budgets WHERE category_id = ? AND currency = ? AND month = ?",
    input.categoryId, input.currency, input.month
  );
  if (existing) {
    await db.runAsync(
      "UPDATE expense_budgets SET amount_minor = ?, updated_at = ? WHERE id = ?",
      input.amountMinor, now, existing.id
    );
  } else {
    await db.runAsync(
      `INSERT INTO expense_budgets
       (id, category_id, currency, month, amount_minor, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      await createId(db), input.categoryId, input.currency, input.month, input.amountMinor, now, now
    );
  }
}

export async function listExpenseBudgets(
  db: SQLiteDatabase, month: string
): Promise<ExpenseBudget[]> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error("Budget month must use YYYY-MM format.");
  }
  return db.getAllAsync<ExpenseBudget>(
    `SELECT b.id, b.category_id, c.name AS category_name, b.currency, b.month,
       b.amount_minor,
       COALESCE(SUM(t.amount_minor), 0) AS spent_minor,
       b.created_at, b.updated_at
     FROM expense_budgets b
     JOIN expense_categories c ON c.id = b.category_id
     LEFT JOIN expense_transactions t
       ON t.category_id = b.category_id
       AND t.currency = b.currency
       AND t.type = 'expense'
       AND substr(t.occurred_on, 1, 7) = b.month
     WHERE b.month = ?
     GROUP BY b.id, b.category_id, c.name, b.currency, b.month,
       b.amount_minor, b.created_at, b.updated_at
     ORDER BY b.currency, c.name COLLATE NOCASE`,
    month
  );
}

export async function deleteExpenseBudget(
  db: SQLiteDatabase, budgetId: string
): Promise<void> {
  const result = await db.runAsync("DELETE FROM expense_budgets WHERE id = ?", budgetId);
  if (result.changes === 0) throw new Error("Budget not found.");
}


export type ExpenseExportRow = {
  id: string;
  type: ExpenseType;
  amount_minor: number;
  currency: ExpenseCurrency;
  occurred_on: string;
  category_name: string;
  description: string | null;
};

export async function listExpenseTransactionsForExport(
  db: SQLiteDatabase, startDate: string, endDate: string
): Promise<ExpenseExportRow[]> {
  validateLocalDate(startDate, "Export start date");
  validateLocalDate(endDate, "Export end date");
  if (endDate < startDate) throw new Error("Export end date cannot be before start date.");
  return db.getAllAsync<ExpenseExportRow>(
    `SELECT t.id, t.type, t.amount_minor, t.currency, t.occurred_on,
       COALESCE(c.name, 'Uncategorised') AS category_name, t.description
     FROM expense_transactions t
     LEFT JOIN expense_categories c ON c.id = t.category_id
     WHERE t.occurred_on >= ? AND t.occurred_on <= ?
     ORDER BY t.occurred_on ASC, t.created_at ASC, t.id ASC`,
    startDate, endDate
  );
}

export type ExpenseCategorySummary = {
  category_id: string | null;
  category_name: string;
  type: ExpenseType;
  currency: ExpenseCurrency;
  total_minor: number;
  transaction_count: number;
};

export async function getExpenseCategorySummary(
  db: SQLiteDatabase, startDate: string, endDate: string
): Promise<ExpenseCategorySummary[]> {
  validateLocalDate(startDate, "Start date");
  validateLocalDate(endDate, "End date");
  if (endDate < startDate) throw new Error("End date cannot be before start date.");
  return db.getAllAsync<ExpenseCategorySummary>(
    `SELECT t.category_id,
       COALESCE(c.name, 'Uncategorised') AS category_name,
       t.type, t.currency, SUM(t.amount_minor) AS total_minor,
       COUNT(*) AS transaction_count
     FROM expense_transactions t
     LEFT JOIN expense_categories c ON c.id = t.category_id
     WHERE t.occurred_on >= ? AND t.occurred_on <= ?
     GROUP BY t.category_id, category_name, t.type, t.currency
     ORDER BY t.currency, t.type, total_minor DESC`,
    startDate, endDate
  );
}

export async function getExpensePeriodSummary(
  db: SQLiteDatabase, startDate: string, endDate: string
): Promise<ExpensePeriodSummary[]> {
  validateLocalDate(startDate, "Start date");
  validateLocalDate(endDate, "End date");
  if (endDate < startDate) throw new Error("End date cannot be before start date.");
  return db.getAllAsync<ExpensePeriodSummary>(
    `SELECT type, currency, SUM(amount_minor) AS totalMinor, COUNT(*) AS transactionCount
     FROM expense_transactions
     WHERE occurred_on >= ? AND occurred_on <= ?
     GROUP BY type, currency
     ORDER BY currency ASC, type ASC`,
    startDate, endDate
  );
}

export type QuickTaskPriority = "low" | "normal" | "high";
export type QuickTask = {
  id: string; title: string; description: string | null; due_date: string | null; priority: QuickTaskPriority;
  is_completed: number; completed_at: string | null; created_at: string; updated_at: string;
};

export async function createQuickTask(
  db: SQLiteDatabase,
  input: { title: string; description?: string | null; dueDate?: string | null; priority?: QuickTaskPriority }
): Promise<QuickTask> {
  const title = input.title.trim();
  if (!title) throw new Error("Task title cannot be empty.");
  if (title.length > 160) throw new Error("Task title must be 160 characters or fewer.");
  const description = input.description?.trim() || null;
  if (description && description.length > 2000) throw new Error("Task description must be 2000 characters or fewer.");
  const dueDate = input.dueDate?.trim() || null;
  if (dueDate) validateLocalDate(dueDate, "Task due date");
  const priority = input.priority ?? "normal";
  if (!["low", "normal", "high"].includes(priority)) throw new Error("Choose a valid task priority.");
  const now = new Date().toISOString();
  const task: QuickTask = {
    id: await createId(db),
    title,
    description,
    due_date: dueDate,
    priority,
    is_completed: 0,
    completed_at: null,
    created_at: now,
    updated_at: now
  };
  await db.runAsync(
    `INSERT INTO quick_tasks (id, title, description, due_date, priority, is_completed, completed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
    task.id, task.title, task.description, task.due_date, task.priority, now, now
  );
  return task;
}

export async function listQuickTasks(db: SQLiteDatabase, view: "today" | "upcoming" | "all" = "today"): Promise<QuickTask[]> {
  const today = currentLocalDate();
  const filter = view === "today"
    ? "WHERE is_completed = 0 AND (due_date IS NULL OR due_date <= ?)"
    : view === "upcoming" ? "WHERE is_completed = 0 AND due_date > ?" : "";
  return db.getAllAsync<QuickTask>(
    `SELECT * FROM quick_tasks ${filter}
     ORDER BY is_completed ASC, CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,
       due_date ASC, CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
       created_at DESC`,
    ...(view === "all" ? [] : [today])
  );
}

export async function setQuickTaskCompleted(db: SQLiteDatabase, id: string, completed: boolean): Promise<void> {
  const now = new Date().toISOString();
  const result = await db.runAsync(
    "UPDATE quick_tasks SET is_completed = ?, completed_at = ?, updated_at = ? WHERE id = ?",
    completed ? 1 : 0, completed ? now : null, now, id
  );
  if (result.changes === 0) throw new Error("Task not found.");
}

export async function deleteQuickTask(db: SQLiteDatabase, id: string): Promise<void> {
  const result = await db.runAsync("DELETE FROM quick_tasks WHERE id = ?", id);
  if (result.changes === 0) throw new Error("Task not found.");
}


export type WisdomKind = "quote" | "lesson" | "thirukkural";
export type WisdomItem = {
  id: string;
  kind: WisdomKind;
  content: string;
  source_title: string | null;
  source_author: string | null;
  language: string;
  translation: string | null;
  explanation: string | null;
  book_id: string | null;
  book_title?: string | null;
  is_favorite: number;
  created_at: string;
  updated_at: string;
};
export type WisdomItemInput = {
  kind: WisdomKind;
  content: string;
  sourceTitle?: string | null;
  sourceAuthor?: string | null;
  language?: string;
  translation?: string | null;
  explanation?: string | null;
  bookId?: string | null;
};

function validateWisdomInput(input: WisdomItemInput): void {
  if (!input.content.trim()) throw new Error("Wisdom content cannot be empty.");
  if (input.content.trim().length > 10000) throw new Error("Wisdom content must be 10,000 characters or fewer.");
  if (!["quote", "lesson", "thirukkural"].includes(input.kind)) throw new Error("Choose a valid wisdom type.");
  if (input.language && input.language.trim().length > 40) throw new Error("Language must be 40 characters or fewer.");
}

export async function createWisdomItem(db: SQLiteDatabase, input: WisdomItemInput): Promise<WisdomItem> {
  validateWisdomInput(input);
  const now = new Date().toISOString();
  const item: WisdomItem = {
    id: await createId(db), kind: input.kind, content: input.content.trim(),
    source_title: input.sourceTitle?.trim() || null,
    source_author: input.sourceAuthor?.trim() || null,
    language: input.language?.trim() || "en",
    translation: input.translation?.trim() || null,
    explanation: input.explanation?.trim() || null,
    book_id: input.bookId || null, is_favorite: 0, created_at: now, updated_at: now
  };
  await db.runAsync(
    `INSERT INTO wisdom_items
      (id, kind, content, source_title, source_author, language, translation, explanation, book_id, is_favorite, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    item.id, item.kind, item.content, item.source_title, item.source_author,
    item.language, item.translation, item.explanation, item.book_id, now, now
  );
  return item;
}

export async function updateWisdomItem(db: SQLiteDatabase, id: string, input: WisdomItemInput): Promise<void> {
  validateWisdomInput(input);
  const result = await db.runAsync(
    `UPDATE wisdom_items SET kind = ?, content = ?, source_title = ?, source_author = ?,
      language = ?, translation = ?, explanation = ?, book_id = ?, updated_at = ?
     WHERE id = ?`,
    input.kind, input.content.trim(), input.sourceTitle?.trim() || null,
    input.sourceAuthor?.trim() || null, input.language?.trim() || "en",
    input.translation?.trim() || null, input.explanation?.trim() || null,
    input.bookId || null, new Date().toISOString(), id
  );
  if (result.changes === 0) throw new Error("Wisdom item not found.");
}

export async function listWisdomItems(
  db: SQLiteDatabase,
  options: { search?: string; favoritesOnly?: boolean; kind?: WisdomKind } = {}
): Promise<WisdomItem[]> {
  const clauses: string[] = [];
  const args: (string | number)[] = [];
  if (options.favoritesOnly) clauses.push("w.is_favorite = 1");
  if (options.kind) { clauses.push("w.kind = ?"); args.push(options.kind); }
  const search = options.search?.trim();
  if (search) {
    clauses.push("(w.content LIKE ? OR w.source_title LIKE ? OR w.source_author LIKE ? OR w.translation LIKE ? OR w.explanation LIKE ?)");
    const pattern = `%${search}%`;
    args.push(pattern, pattern, pattern, pattern, pattern);
  }
  return db.getAllAsync<WisdomItem>(
    `SELECT w.*, b.title AS book_title
     FROM wisdom_items w LEFT JOIN books b ON b.id = w.book_id
     ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""}
     ORDER BY w.is_favorite DESC, w.updated_at DESC LIMIT 300`,
    ...args
  );
}

export async function setWisdomFavorite(db: SQLiteDatabase, id: string, favorite: boolean): Promise<void> {
  const result = await db.runAsync(
    "UPDATE wisdom_items SET is_favorite = ?, updated_at = ? WHERE id = ?",
    favorite ? 1 : 0, new Date().toISOString(), id
  );
  if (result.changes === 0) throw new Error("Wisdom item not found.");
}

export async function deleteWisdomItem(db: SQLiteDatabase, id: string): Promise<void> {
  const result = await db.runAsync("DELETE FROM wisdom_items WHERE id = ?", id);
  if (result.changes === 0) throw new Error("Wisdom item not found.");
}


export type YearInReview = {
  year: number;
  routineCompletions: number;
  routineDaysCompleted: number;
  routinesUsed: number;
  booksCompleted: number;
  readingSessions: number;
  pagesRead: number;
  minutesRead: number;
  tasksCreated: number;
  tasksCompleted: number;
  wisdomSaved: number;
  capturesCreated: number;
  money: { currency: ExpenseCurrency; incomeMinor: number; expenseMinor: number; transactionCount: number }[];
};

export async function getYearInReview(
  db: SQLiteDatabase,
  year: number
): Promise<YearInReview> {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw new Error("Choose a valid calendar year.");
  }
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const startIso = `${start}T00:00:00.000Z`;
  const endIso = `${year + 1}-01-01T00:00:00.000Z`;
  const [
    routine, reading, completedBooks, tasks, wisdom, captures, money
  ] = await Promise.all([
    db.getFirstAsync<{ completions: number; days: number; routines: number }>(
      `SELECT COUNT(*) AS completions,
        COUNT(DISTINCT local_date) AS days,
        COUNT(DISTINCT routine_id) AS routines
       FROM routine_completions WHERE local_date >= ? AND local_date <= ?`,
      start, end
    ),
    db.getFirstAsync<{ sessions: number; pages: number; minutes: number }>(
      `SELECT COUNT(*) AS sessions, COALESCE(SUM(pages_read), 0) AS pages,
        COALESCE(SUM(duration_minutes), 0) AS minutes
       FROM reading_sessions WHERE session_date >= ? AND session_date <= ?`,
      start, end
    ),
    db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM books WHERE status = 'completed' AND completed_on >= ? AND completed_on <= ?",
      start, end
    ),
    db.getFirstAsync<{ created: number; completed: number }>(
      `SELECT
        (SELECT COUNT(*) FROM quick_tasks WHERE created_at >= ? AND created_at < ?) AS created,
        (SELECT COUNT(*) FROM quick_tasks WHERE completed_at >= ? AND completed_at < ?) AS completed`,
      startIso, endIso, startIso, endIso
    ),
    db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM wisdom_items WHERE created_at >= ? AND created_at < ?",
      startIso, endIso
    ),
    db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM quick_captures WHERE captured_at >= ? AND captured_at < ?",
      startIso, endIso
    ),
    db.getAllAsync<{ currency: ExpenseCurrency; income: number; expense: number; count: number }>(
      `SELECT currency,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount_minor ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_minor ELSE 0 END), 0) AS expense,
        COUNT(*) AS count
       FROM expense_transactions
       WHERE occurred_on >= ? AND occurred_on <= ?
       GROUP BY currency ORDER BY currency`,
      start, end
    )
  ]);

  return {
    year,
    routineCompletions: routine?.completions ?? 0,
    routineDaysCompleted: routine?.days ?? 0,
    routinesUsed: routine?.routines ?? 0,
    booksCompleted: completedBooks?.count ?? 0,
    readingSessions: reading?.sessions ?? 0,
    pagesRead: reading?.pages ?? 0,
    minutesRead: reading?.minutes ?? 0,
    tasksCreated: tasks?.created ?? 0,
    tasksCompleted: tasks?.completed ?? 0,
    wisdomSaved: wisdom?.count ?? 0,
    capturesCreated: captures?.count ?? 0,
    money: money.map(row => ({
      currency: row.currency, incomeMinor: row.income,
      expenseMinor: row.expense, transactionCount: row.count
    }))
  };
}


export type MilestoneCategory = "personal" | "family" | "learning" | "career" | "health" | "finance" | "other";
export type MilestoneStatus = "active" | "completed" | "paused" | "cancelled";
export type PersonalMilestone = {
  id: string;
  title: string;
  description: string | null;
  category: MilestoneCategory;
  target_date: string | null;
  progress: number;
  status: MilestoneStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};
export type PersonalMilestoneInput = {
  title: string;
  description?: string | null;
  category?: MilestoneCategory;
  targetDate?: string | null;
  progress?: number;
};

function validateMilestone(input: PersonalMilestoneInput): void {
  if (!input.title.trim()) throw new Error("Milestone title cannot be empty.");
  if (input.title.trim().length > 120) throw new Error("Milestone title must be 120 characters or fewer.");
  if (input.description && input.description.length > 2000) throw new Error("Description must be 2,000 characters or fewer.");
  if (input.targetDate) validateLocalDate(input.targetDate, "Target date");
  if (input.progress !== undefined && (!Number.isInteger(input.progress) || input.progress < 0 || input.progress > 100)) {
    throw new Error("Progress must be a whole number between 0 and 100.");
  }
  if (input.category && !["personal", "family", "learning", "career", "health", "finance", "other"].includes(input.category)) {
    throw new Error("Choose a valid milestone category.");
  }
}

export async function createPersonalMilestone(db: SQLiteDatabase, input: PersonalMilestoneInput): Promise<PersonalMilestone> {
  validateMilestone(input);
  const now = new Date().toISOString();
  const milestone: PersonalMilestone = {
    id: await createId(db), title: input.title.trim(),
    description: input.description?.trim() || null,
    category: input.category ?? "personal", target_date: input.targetDate || null,
    progress: input.progress ?? 0, status: input.progress === 100 ? "completed" : "active",
    completed_at: input.progress === 100 ? now : null, created_at: now, updated_at: now
  };
  await db.runAsync(
    `INSERT INTO personal_milestones
      (id, title, description, category, target_date, progress, status, completed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    milestone.id, milestone.title, milestone.description, milestone.category,
    milestone.target_date, milestone.progress, milestone.status, milestone.completed_at, now, now
  );
  return milestone;
}

export async function updatePersonalMilestone(db: SQLiteDatabase, id: string, input: PersonalMilestoneInput): Promise<void> {
  validateMilestone(input);
  const existing = await db.getFirstAsync<PersonalMilestone>("SELECT * FROM personal_milestones WHERE id = ?", id);
  if (!existing) throw new Error("Milestone not found.");
  const progress = input.progress ?? existing.progress;
  const status: MilestoneStatus = progress === 100 ? "completed" :
    existing.status === "cancelled" ? "cancelled" :
    existing.status === "paused" ? "paused" : "active";
  const now = new Date().toISOString();
  const completedAt = status === "completed" ? (existing.completed_at ?? now) : null;
  await db.runAsync(
    `UPDATE personal_milestones SET title = ?, description = ?, category = ?,
      target_date = ?, progress = ?, status = ?, completed_at = ?, updated_at = ?
     WHERE id = ?`,
    input.title.trim(), input.description?.trim() || null,
    input.category ?? existing.category, input.targetDate === undefined ? existing.target_date : input.targetDate,
    progress, status, completedAt, now, id
  );
}

export async function listPersonalMilestones(
  db: SQLiteDatabase,
  status: "active" | "paused" | "completed" | "cancelled" | "all" = "active"
): Promise<PersonalMilestone[]> {
  const filter = status === "all" ? "" : "WHERE status = ?";
  return db.getAllAsync<PersonalMilestone>(
    `SELECT * FROM personal_milestones ${filter}
     ORDER BY CASE WHEN status = 'active' THEN 0 WHEN status = 'paused' THEN 1 ELSE 2 END,
       CASE WHEN target_date IS NULL THEN 1 ELSE 0 END, target_date ASC, updated_at DESC`,
    ...(status === "all" ? [] : [status])
  );
}

export async function setPersonalMilestoneStatus(
  db: SQLiteDatabase, id: string, status: "active" | "paused" | "cancelled"
): Promise<void> {
  const now = new Date().toISOString();
  const result = await db.runAsync(
    "UPDATE personal_milestones SET status = ?, completed_at = NULL, updated_at = ? WHERE id = ?",
    status, now, id
  );
  if (result.changes === 0) throw new Error("Milestone not found.");
}

export async function deletePersonalMilestone(db: SQLiteDatabase, id: string): Promise<void> {
  const result = await db.runAsync("DELETE FROM personal_milestones WHERE id = ?", id);
  if (result.changes === 0) throw new Error("Milestone not found.");
}


/** Removes the most recently logged completion for a routine on a local calendar date. */
export async function undoLatestRoutineCompletion(
  db: SQLiteDatabase,
  routineId: string,
  localDate: string
): Promise<void> {
  validateLocalDate(localDate, "Completion date");
  const result = await db.runAsync(
    `DELETE FROM routine_completions
     WHERE id = (
       SELECT id FROM routine_completions
       WHERE routine_id = ? AND local_date = ?
       ORDER BY completed_at DESC, created_at DESC, id DESC
       LIMIT 1
     )`,
    routineId,
    localDate
  );
  if (result.changes === 0) throw new Error("There is no completion to undo for today.");
  afterWidgetSourceChange(db);
}
