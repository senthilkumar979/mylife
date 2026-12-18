export const MYLIFE_EXPORT_FORMAT = "mylife-export" as const;
export const MYLIFE_EXPORT_FORMAT_VERSION = 1;

export const PORTABLE_PREFERENCE_KEYS = [
  "reading_weekly_target_pages",
  "routine_notifications_enabled",
  "routine_quiet_hours_enabled",
  "routine_quiet_hours_start",
  "routine_quiet_hours_end"
] as const;

export type PortablePreferenceKey = (typeof PORTABLE_PREFERENCE_KEYS)[number];
export type CurrencyCode = "EUR" | "INR";

export interface ExportAttachment {
  path: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  contentBase64: string;
}

export interface ExportRoutine {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  dailyTarget: number;
  isActive: boolean;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExportRoutineSchedule {
  id: string;
  routineId: string;
  localTime: string;
  weekdaysMask: number;
  createdAt: string;
}

export interface ExportRoutineCompletion {
  id: string;
  routineId: string;
  localDate: string;
  completedAt: string;
  note: string | null;
  createdAt: string;
}

export interface ExportRoutineDayMark {
  routineId: string;
  localDate: string;
  mark: "rest" | "skipped";
  note: string | null;
  createdAt: string;
}

export interface ExportBook {
  id: string;
  title: string;
  author: string | null;
  totalPages: number | null;
  currentPage: number;
  coverPath: string | null;
  genre: string | null;
  language: string | null;
  isbn: string | null;
  status: "to_read" | "reading" | "completed" | "paused";
  rating: number | null;
  startedOn: string | null;
  completedOn: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExportReadingSession {
  id: string;
  bookId: string;
  sessionDate: string;
  startPage: number | null;
  endPage: number | null;
  pagesRead: number;
  durationMinutes: number | null;
  note: string | null;
  createdAt: string;
}

export interface ExportBookJournalEntry {
  id: string;
  bookId: string;
  type: "note" | "quote" | "character" | "lesson" | "observation" | "summary";
  content: string;
  pageReference: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExportQuickCapture {
  id: string;
  content: string;
  type: "idea" | "thought" | "quote" | "task" | "bookNote";
  capturedAt: string;
  status: "inbox" | "processed" | "archived";
  convertedTaskId: string | null;
  convertedKind: "task" | "note" | "readingIdea" | null;
}

export interface ExportExpenseCategory {
  id: string;
  name: string;
  type: "income" | "expense";
  isBuiltin: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExportExpenseTransaction {
  id: string;
  type: "income" | "expense";
  amountMinor: number;
  currency: CurrencyCode;
  categoryId: string | null;
  description: string | null;
  occurredOn: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportBudget {
  id: string;
  categoryId: string;
  currency: CurrencyCode;
  month: string;
  amountMinor: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExportQuickTask {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  priority: "low" | "normal" | "high";
  isCompleted: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExportTodayPriority {
  taskId: string;
  localDate: string;
  sortOrder: number;
  createdAt: string;
}

export interface ExportWisdomEntry {
  id: string;
  kind: "quote" | "lesson" | "thirukkural";
  content: string;
  sourceTitle: string | null;
  sourceAuthor: string | null;
  language: string;
  translation: string | null;
  explanation: string | null;
  bookId: string | null;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExportPersonalMilestone {
  id: string;
  title: string;
  description: string | null;
  category: "personal" | "family" | "learning" | "career" | "health" | "finance" | "other";
  targetDate: string | null;
  progress: number;
  status: "active" | "completed" | "paused" | "cancelled";
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExportDailyReflection {
  localDate: string;
  wentWell: string;
  improve: string;
  learned: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportData {
  preferences: Partial<Record<PortablePreferenceKey, string>>;
  routines: ExportRoutine[];
  routineSchedules: ExportRoutineSchedule[];
  routineCompletions: ExportRoutineCompletion[];
  routineDayMarks: ExportRoutineDayMark[];
  books: ExportBook[];
  readingSessions: ExportReadingSession[];
  bookJournalEntries: ExportBookJournalEntry[];
  quickCaptures: ExportQuickCapture[];
  expenseCategories: ExportExpenseCategory[];
  expenseTransactions: ExportExpenseTransaction[];
  budgets: ExportBudget[];
  quickTasks: ExportQuickTask[];
  todayPriorities: ExportTodayPriority[];
  wisdomEntries: ExportWisdomEntry[];
  personalMilestones: ExportPersonalMilestone[];
  dailyReflections: ExportDailyReflection[];
  attachments: ExportAttachment[];
}

export interface MyLifeExportDocument {
  format: typeof MYLIFE_EXPORT_FORMAT;
  formatVersion: typeof MYLIFE_EXPORT_FORMAT_VERSION;
  exportedAt: string;
  appVersion: string;
  databaseSchemaVersion: number;
  timezone: string;
  data: ExportData;
}

export type ImportAction = "import" | "skip" | "reject";

export interface ImportItemDecision {
  collection: keyof ExportData;
  id: string;
  action: ImportAction;
  reason?: string;
}

export interface ImportPreview {
  decisions: ImportItemDecision[];
  counts: {
    wouldImport: number;
    wouldSkip: number;
    wouldReject: number;
  };
}

export interface ImportApplyResult {
  mode: "merge" | "replace";
  imported: number;
  skipped: number;
  rejected: number;
  decisions: ImportItemDecision[];
}

export function emptyExportData(): ExportData {
  return {
    preferences: {},
    routines: [],
    routineSchedules: [],
    routineCompletions: [],
    routineDayMarks: [],
    books: [],
    readingSessions: [],
    bookJournalEntries: [],
    quickCaptures: [],
    expenseCategories: [],
    expenseTransactions: [],
    budgets: [],
    quickTasks: [],
    todayPriorities: [],
    wisdomEntries: [],
    personalMilestones: [],
    dailyReflections: [],
    attachments: []
  };
}
