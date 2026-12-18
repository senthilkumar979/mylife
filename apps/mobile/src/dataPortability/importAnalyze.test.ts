import { describe, expect, it, vi } from "vitest";
import { previewImport } from "./importAnalyze";
import {
  MYLIFE_EXPORT_FORMAT,
  MYLIFE_EXPORT_FORMAT_VERSION,
  emptyExportData,
  type MyLifeExportDocument
} from "./types";

function createDb(existing: Record<string, string[]> = {}) {
  return {
    getAllAsync: vi.fn(async (sql: string) => {
      if (sql.includes("FROM routines")) return (existing.routines ?? []).map(id => ({ id }));
      if (sql.includes("FROM routine_schedules")) return (existing.schedules ?? []).map(id => ({ id }));
      if (sql.includes("FROM routine_completions")) return (existing.completions ?? []).map(id => ({ id }));
      if (sql.includes("FROM books")) return (existing.books ?? []).map(id => ({ id }));
      if (sql.includes("FROM reading_sessions")) return (existing.sessions ?? []).map(id => ({ id }));
      if (sql.includes("FROM book_journal_entries")) return (existing.journals ?? []).map(id => ({ id }));
      if (sql.includes("FROM quick_captures")) return (existing.captures ?? []).map(id => ({ id }));
      if (sql.includes("FROM expense_categories")) return (existing.categories ?? []).map(id => ({ id }));
      if (sql.includes("FROM expense_transactions")) return (existing.transactions ?? []).map(id => ({ id }));
      if (sql.includes("FROM expense_budgets")) return (existing.budgets ?? []).map(id => ({ id }));
      if (sql.includes("FROM quick_tasks")) return (existing.tasks ?? []).map(id => ({ id }));
      if (sql.includes("FROM wisdom_items")) return (existing.wisdom ?? []).map(id => ({ id }));
      if (sql.includes("FROM personal_milestones")) return (existing.milestones ?? []).map(id => ({ id }));
      if (sql.includes("routine_day_marks")) return (existing.marks ?? []).map(id => ({ id }));
      if (sql.includes("today_priorities")) return (existing.priorities ?? []).map(id => ({ id }));
      if (sql.includes("daily_reflections")) return (existing.reflections ?? []).map(id => ({ id }));
      return [];
    }),
    getFirstAsync: vi.fn(async () => null)
  };
}

function documentWithRoutine(id: string): MyLifeExportDocument {
  const data = emptyExportData();
  data.routines.push({
    id,
    name: "Walk",
    description: null,
    category: null,
    dailyTarget: 1,
    isActive: true,
    startDate: null,
    endDate: null,
    createdAt: "2026-12-18T10:00:00.000Z",
    updatedAt: "2026-12-18T10:00:00.000Z"
  });
  return {
    format: MYLIFE_EXPORT_FORMAT,
    formatVersion: MYLIFE_EXPORT_FORMAT_VERSION,
    exportedAt: "2026-12-18T10:00:00.000Z",
    appVersion: "0.1.0",
    databaseSchemaVersion: 13,
    timezone: "UTC",
    data
  };
}

describe("previewImport", () => {
  it("skips duplicate IDs on merge and imports new ones", async () => {
    const existingId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const newId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const document = documentWithRoutine(existingId);
    document.data.routines.push({
      ...document.data.routines[0],
      id: newId,
      name: "Read"
    });
    const preview = await previewImport(
      createDb({ routines: [existingId] }) as never,
      document,
      "merge"
    );
    expect(preview.counts.wouldSkip).toBe(1);
    expect(preview.counts.wouldImport).toBe(1);
  });

  it("rejects child rows with missing relationships on merge", async () => {
    const data = emptyExportData();
    data.readingSessions.push({
      id: "cccccccccccccccccccccccccccccccc",
      bookId: "missingbookmissingbookmissingbo",
      sessionDate: "2026-12-18",
      startPage: null,
      endPage: null,
      pagesRead: 1,
      durationMinutes: null,
      note: null,
      createdAt: "2026-12-18T10:00:00.000Z"
    });
    const document: MyLifeExportDocument = {
      format: MYLIFE_EXPORT_FORMAT,
      formatVersion: MYLIFE_EXPORT_FORMAT_VERSION,
      exportedAt: "2026-12-18T10:00:00.000Z",
      appVersion: "0.1.0",
      databaseSchemaVersion: 13,
      timezone: "UTC",
      data
    };
    const preview = await previewImport(createDb() as never, document, "merge");
    expect(preview.counts.wouldReject).toBe(1);
    expect(preview.decisions[0].reason).toMatch(/Missing book/);
  });

  it("marks all rows as import for replace mode", async () => {
    const document = documentWithRoutine("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    const preview = await previewImport(createDb({ routines: ["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"] }) as never, document, "replace");
    expect(preview.counts.wouldImport).toBe(1);
    expect(preview.counts.wouldSkip).toBe(0);
  });
});
