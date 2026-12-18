import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///documents/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
  writeAsStringAsync: vi.fn(),
  makeDirectoryAsync: vi.fn()
}));
vi.mock("../attachments/bookCovers", () => ({
  getBookCoverUri: (path: string) => `file:///documents/${path}`,
  MAX_BOOK_COVER_BYTES: 12 * 1024 * 1024
}));

import { bytesFromBase64, sha256OfBytes, base64FromBytes } from "./attachmentCodec";
import { parseAndValidateExportJson, validateExportDocument } from "./schema";
import {
  MYLIFE_EXPORT_FORMAT,
  MYLIFE_EXPORT_FORMAT_VERSION,
  emptyExportData,
  type MyLifeExportDocument
} from "./types";

async function sampleAttachment(path = "book-covers/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/cover-1-1.jpg") {
  const bytes = new TextEncoder().encode("cover-bytes");
  const contentBase64 = base64FromBytes(bytes);
  return {
    path,
    mimeType: "image/jpeg",
    sizeBytes: bytes.length,
    sha256: await sha256OfBytes(bytes),
    contentBase64
  };
}

async function baseDocument(overrides: Partial<MyLifeExportDocument> = {}): Promise<MyLifeExportDocument> {
  const data = overrides.data ?? emptyExportData();
  return {
    format: MYLIFE_EXPORT_FORMAT,
    formatVersion: MYLIFE_EXPORT_FORMAT_VERSION,
    exportedAt: "2026-12-18T10:00:00.000Z",
    appVersion: "0.1.0",
    databaseSchemaVersion: 13,
    timezone: "Europe/Berlin",
    ...overrides,
    data
  };
}

beforeAll(() => {
  // Ensure Web Crypto is available for attachment checksums in Node.
  expect(crypto.subtle).toBeDefined();
});

describe("validateExportDocument", () => {
  it("accepts a full empty schema envelope", async () => {
    const document = await validateExportDocument(await baseDocument());
    expect(document.format).toBe("mylife-export");
    expect(document.data.routines).toEqual([]);
  });

  it("preserves Tamil and Unicode text", async () => {
    const data = emptyExportData();
    data.wisdomEntries.push({
      id: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      kind: "thirukkural",
      content: "அறம்",
      sourceTitle: "திருக்குறள்",
      sourceAuthor: "வள்ளுவர்",
      language: "ta",
      translation: "Virtue",
      explanation: "🙂",
      bookId: null,
      isFavorite: true,
      createdAt: "2026-12-18T10:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z"
    });
    const document = await validateExportDocument(await baseDocument({ data }));
    expect(document.data.wisdomEntries[0].content).toBe("அறம்");
    expect(document.data.wisdomEntries[0].sourceTitle).toBe("திருக்குறள்");
  });

  it("preserves EUR and INR amountMinor values", async () => {
    const data = emptyExportData();
    data.expenseCategories.push({
      id: "builtin-expense-food",
      name: "Food",
      type: "expense",
      isBuiltin: true,
      isArchived: false,
      createdAt: "2026-12-18T10:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z"
    });
    data.expenseTransactions.push(
      {
        id: "cccccccccccccccccccccccccccccccc",
        type: "expense",
        amountMinor: 1299,
        currency: "EUR",
        categoryId: "builtin-expense-food",
        description: "Coffee",
        occurredOn: "2026-12-18",
        createdAt: "2026-12-18T10:00:00.000Z",
        updatedAt: "2026-12-18T10:00:00.000Z"
      },
      {
        id: "dddddddddddddddddddddddddddddddd",
        type: "expense",
        amountMinor: 50000,
        currency: "INR",
        categoryId: "builtin-expense-food",
        description: "Lunch",
        occurredOn: "2026-12-18",
        createdAt: "2026-12-18T10:00:00.000Z",
        updatedAt: "2026-12-18T10:00:00.000Z"
      }
    );
    const document = await validateExportDocument(await baseDocument({ data }));
    expect(document.data.expenseTransactions.map(item => [item.currency, item.amountMinor])).toEqual([
      ["EUR", 1299],
      ["INR", 50000]
    ]);
  });

  it("rejects invalid JSON", async () => {
    await expect(parseAndValidateExportJson("{not-json")).rejects.toThrow(/not valid JSON/);
  });

  it("rejects unsupported format versions", async () => {
    const document = await baseDocument();
    await expect(validateExportDocument({ ...document, formatVersion: 99 })).rejects.toThrow(
      /Unsupported export format version/
    );
  });

  it("rejects schema versions newer than the app", async () => {
    await expect(validateExportDocument(await baseDocument({ databaseSchemaVersion: 999 }))).rejects.toThrow(
      /newer than this app/
    );
  });

  it("rejects duplicate IDs inside the file", async () => {
    const data = emptyExportData();
    const routine = {
      id: "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
      name: "Walk",
      description: null,
      category: null,
      dailyTarget: 1,
      isActive: true,
      startDate: null,
      endDate: null,
      createdAt: "2026-12-18T10:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z"
    };
    data.routines.push(routine, { ...routine });
    await expect(validateExportDocument(await baseDocument({ data }))).rejects.toThrow(/Duplicate routine id/);
  });

  it("rejects missing relationships", async () => {
    const data = emptyExportData();
    data.readingSessions.push({
      id: "ffffffffffffffffffffffffffffffff",
      bookId: "missingbookmissingbookmissingbo",
      sessionDate: "2026-12-18",
      startPage: 1,
      endPage: 2,
      pagesRead: 1,
      durationMinutes: null,
      note: null,
      createdAt: "2026-12-18T10:00:00.000Z"
    });
    await expect(validateExportDocument(await baseDocument({ data }))).rejects.toThrow(/missing book/);
  });

  it("rejects missing attachments for coverPath", async () => {
    const data = emptyExportData();
    data.books.push({
      id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      title: "Book",
      author: null,
      totalPages: 10,
      currentPage: 1,
      coverPath: "book-covers/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/cover-1-1.jpg",
      genre: null,
      language: null,
      isbn: null,
      status: "reading",
      rating: null,
      startedOn: null,
      completedOn: null,
      createdAt: "2026-12-18T10:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z"
    });
    await expect(validateExportDocument(await baseDocument({ data }))).rejects.toThrow(/cover attachment is missing/);
  });

  it("accepts a book with a valid packaged attachment", async () => {
    const data = emptyExportData();
    const attachment = await sampleAttachment();
    data.attachments.push(attachment);
    data.books.push({
      id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      title: "Book",
      author: null,
      totalPages: 10,
      currentPage: 1,
      coverPath: attachment.path,
      genre: null,
      language: null,
      isbn: null,
      status: "reading",
      rating: null,
      startedOn: null,
      completedOn: null,
      createdAt: "2026-12-18T10:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z"
    });
    const document = await validateExportDocument(await baseDocument({ data }));
    expect(document.data.attachments[0].sha256).toHaveLength(64);
    expect(bytesFromBase64(document.data.attachments[0].contentBase64).length).toBe(attachment.sizeBytes);
  });
});
