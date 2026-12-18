import type {
  ExportBook,
  ExportBookJournalEntry,
  ExportBudget,
  ExportDailyReflection,
  ExportExpenseCategory,
  ExportExpenseTransaction,
  ExportPersonalMilestone,
  ExportQuickCapture,
  ExportQuickTask,
  ExportReadingSession,
  ExportRoutine,
  ExportRoutineCompletion,
  ExportRoutineDayMark,
  ExportRoutineSchedule,
  ExportTodayPriority,
  ExportWisdomEntry
} from "./types";

function boolFromInt(value: number): boolean {
  return value === 1;
}

function intFromBool(value: boolean): number {
  return value ? 1 : 0;
}

type SqlValue = string | number | null;


export function mapRoutine(row: Record<string, unknown>): ExportRoutine {
  return {
    id: String(row.id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    category: (row.category as string | null) ?? null,
    dailyTarget: Number(row.daily_target),
    isActive: boolFromInt(Number(row.is_active)),
    startDate: (row.start_date as string | null) ?? null,
    endDate: (row.end_date as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function routineToRow(item: ExportRoutine): SqlValue[] {
  return [
    item.id, item.name, item.description, item.category, item.dailyTarget,
    intFromBool(item.isActive), item.startDate, item.endDate, item.createdAt, item.updatedAt
  ];
}

export function mapRoutineSchedule(row: Record<string, unknown>): ExportRoutineSchedule {
  return {
    id: String(row.id),
    routineId: String(row.routine_id),
    localTime: String(row.local_time),
    weekdaysMask: Number(row.weekdays_mask),
    createdAt: String(row.created_at)
  };
}

export function routineScheduleToRow(item: ExportRoutineSchedule): SqlValue[] {
  return [item.id, item.routineId, item.localTime, item.weekdaysMask, item.createdAt];
}

export function mapRoutineCompletion(row: Record<string, unknown>): ExportRoutineCompletion {
  return {
    id: String(row.id),
    routineId: String(row.routine_id),
    localDate: String(row.local_date),
    completedAt: String(row.completed_at),
    note: (row.note as string | null) ?? null,
    createdAt: String(row.created_at)
  };
}

export function routineCompletionToRow(item: ExportRoutineCompletion): SqlValue[] {
  return [item.id, item.routineId, item.localDate, item.completedAt, item.note, item.createdAt];
}

export function mapRoutineDayMark(row: Record<string, unknown>): ExportRoutineDayMark {
  return {
    routineId: String(row.routine_id),
    localDate: String(row.local_date),
    mark: row.mark as "rest" | "skipped",
    note: (row.note as string | null) ?? null,
    createdAt: String(row.created_at)
  };
}

export function routineDayMarkToRow(item: ExportRoutineDayMark): SqlValue[] {
  return [item.routineId, item.localDate, item.mark, item.note, item.createdAt];
}

export function mapBook(row: Record<string, unknown>): ExportBook {
  return {
    id: String(row.id),
    title: String(row.title),
    author: (row.author as string | null) ?? null,
    totalPages: row.total_pages == null ? null : Number(row.total_pages),
    currentPage: Number(row.current_page),
    coverPath: (row.cover_path as string | null) ?? null,
    genre: (row.genre as string | null) ?? null,
    language: (row.language as string | null) ?? null,
    isbn: (row.isbn as string | null) ?? null,
    status: row.status as ExportBook["status"],
    rating: row.rating == null ? null : Number(row.rating),
    startedOn: (row.started_on as string | null) ?? null,
    completedOn: (row.completed_on as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function bookToRow(item: ExportBook): SqlValue[] {
  return [
    item.id, item.title, item.author, item.totalPages, item.currentPage, item.coverPath,
    item.genre, item.language, item.isbn, item.status, item.rating, item.startedOn,
    item.completedOn, item.createdAt, item.updatedAt
  ];
}

export function mapReadingSession(row: Record<string, unknown>): ExportReadingSession {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    sessionDate: String(row.session_date),
    startPage: row.start_page == null ? null : Number(row.start_page),
    endPage: row.end_page == null ? null : Number(row.end_page),
    pagesRead: Number(row.pages_read),
    durationMinutes: row.duration_minutes == null ? null : Number(row.duration_minutes),
    note: (row.note as string | null) ?? null,
    createdAt: String(row.created_at)
  };
}

export function readingSessionToRow(item: ExportReadingSession): SqlValue[] {
  return [
    item.id, item.bookId, item.sessionDate, item.startPage, item.endPage,
    item.pagesRead, item.durationMinutes, item.note, item.createdAt
  ];
}

export function mapBookJournal(row: Record<string, unknown>): ExportBookJournalEntry {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    type: row.type as ExportBookJournalEntry["type"],
    content: String(row.content),
    pageReference: (row.page_reference as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function bookJournalToRow(item: ExportBookJournalEntry): SqlValue[] {
  return [item.id, item.bookId, item.type, item.content, item.pageReference, item.createdAt, item.updatedAt];
}

export function mapQuickCapture(row: Record<string, unknown>): ExportQuickCapture {
  return {
    id: String(row.id),
    content: String(row.content),
    type: row.type as ExportQuickCapture["type"],
    capturedAt: String(row.captured_at),
    status: row.status as ExportQuickCapture["status"],
    convertedTaskId: (row.converted_task_id as string | null) ?? null,
    convertedKind: (row.converted_kind as ExportQuickCapture["convertedKind"]) ?? null
  };
}

export function quickCaptureToRow(item: ExportQuickCapture): SqlValue[] {
  return [
    item.id, item.content, item.type, item.capturedAt, item.status,
    item.convertedTaskId, item.convertedKind
  ];
}

export function mapExpenseCategory(row: Record<string, unknown>): ExportExpenseCategory {
  return {
    id: String(row.id),
    name: String(row.name),
    type: row.type as ExportExpenseCategory["type"],
    isBuiltin: boolFromInt(Number(row.is_builtin)),
    isArchived: boolFromInt(Number(row.is_archived)),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function expenseCategoryToRow(item: ExportExpenseCategory): SqlValue[] {
  return [
    item.id, item.name, item.type, intFromBool(item.isBuiltin), intFromBool(item.isArchived),
    item.createdAt, item.updatedAt
  ];
}

export function mapExpenseTransaction(row: Record<string, unknown>): ExportExpenseTransaction {
  return {
    id: String(row.id),
    type: row.type as ExportExpenseTransaction["type"],
    amountMinor: Number(row.amount_minor),
    currency: row.currency as ExportExpenseTransaction["currency"],
    categoryId: (row.category_id as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    occurredOn: String(row.occurred_on),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function expenseTransactionToRow(item: ExportExpenseTransaction): SqlValue[] {
  return [
    item.id, item.type, item.amountMinor, item.currency, item.categoryId,
    item.description, item.occurredOn, item.createdAt, item.updatedAt
  ];
}

export function mapBudget(row: Record<string, unknown>): ExportBudget {
  return {
    id: String(row.id),
    categoryId: String(row.category_id),
    currency: row.currency as ExportBudget["currency"],
    month: String(row.month),
    amountMinor: Number(row.amount_minor),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function budgetToRow(item: ExportBudget): SqlValue[] {
  return [
    item.id, item.categoryId, item.currency, item.month, item.amountMinor,
    item.createdAt, item.updatedAt
  ];
}

export function mapQuickTask(row: Record<string, unknown>): ExportQuickTask {
  return {
    id: String(row.id),
    title: String(row.title),
    description: (row.description as string | null) ?? null,
    dueDate: (row.due_date as string | null) ?? null,
    priority: row.priority as ExportQuickTask["priority"],
    isCompleted: boolFromInt(Number(row.is_completed)),
    completedAt: (row.completed_at as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function quickTaskToRow(item: ExportQuickTask): SqlValue[] {
  return [
    item.id, item.title, item.description, item.dueDate, item.priority,
    intFromBool(item.isCompleted), item.completedAt, item.createdAt, item.updatedAt
  ];
}

export function mapTodayPriority(row: Record<string, unknown>): ExportTodayPriority {
  return {
    taskId: String(row.task_id),
    localDate: String(row.local_date),
    sortOrder: Number(row.sort_order),
    createdAt: String(row.created_at)
  };
}

export function todayPriorityToRow(item: ExportTodayPriority): SqlValue[] {
  return [item.taskId, item.localDate, item.sortOrder, item.createdAt];
}

export function mapWisdom(row: Record<string, unknown>): ExportWisdomEntry {
  return {
    id: String(row.id),
    kind: row.kind as ExportWisdomEntry["kind"],
    content: String(row.content),
    sourceTitle: (row.source_title as string | null) ?? null,
    sourceAuthor: (row.source_author as string | null) ?? null,
    language: String(row.language),
    translation: (row.translation as string | null) ?? null,
    explanation: (row.explanation as string | null) ?? null,
    bookId: (row.book_id as string | null) ?? null,
    isFavorite: boolFromInt(Number(row.is_favorite)),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function wisdomToRow(item: ExportWisdomEntry): SqlValue[] {
  return [
    item.id, item.kind, item.content, item.sourceTitle, item.sourceAuthor, item.language,
    item.translation, item.explanation, item.bookId, intFromBool(item.isFavorite),
    item.createdAt, item.updatedAt
  ];
}

export function mapMilestone(row: Record<string, unknown>): ExportPersonalMilestone {
  return {
    id: String(row.id),
    title: String(row.title),
    description: (row.description as string | null) ?? null,
    category: row.category as ExportPersonalMilestone["category"],
    targetDate: (row.target_date as string | null) ?? null,
    progress: Number(row.progress),
    status: row.status as ExportPersonalMilestone["status"],
    completedAt: (row.completed_at as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function milestoneToRow(item: ExportPersonalMilestone): SqlValue[] {
  return [
    item.id, item.title, item.description, item.category, item.targetDate, item.progress,
    item.status, item.completedAt, item.createdAt, item.updatedAt
  ];
}

export function mapReflection(row: Record<string, unknown>): ExportDailyReflection {
  return {
    localDate: String(row.local_date),
    wentWell: String(row.went_well),
    improve: String(row.improve),
    learned: String(row.learned),
    notes: String(row.notes),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function reflectionToRow(item: ExportDailyReflection): SqlValue[] {
  return [
    item.localDate, item.wentWell, item.improve, item.learned, item.notes,
    item.createdAt, item.updatedAt
  ];
}
