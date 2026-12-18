import { describe, expect, it } from "vitest";
import {
  expenseTransactionToRow,
  mapExpenseTransaction,
  mapWisdom,
  wisdomToRow
} from "./fieldMap";

describe("fieldMap round-trip", () => {
  it("round-trips EUR amountMinor without coercion to float", () => {
    const mapped = mapExpenseTransaction({
      id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      type: "expense",
      amount_minor: 1999,
      currency: "EUR",
      category_id: null,
      description: "Café",
      occurred_on: "2026-12-18",
      created_at: "2026-12-18T10:00:00.000Z",
      updated_at: "2026-12-18T10:00:00.000Z"
    });
    expect(mapped.amountMinor).toBe(1999);
    expect(mapped.currency).toBe("EUR");
    expect(expenseTransactionToRow(mapped)[2]).toBe(1999);
  });

  it("round-trips Tamil wisdom content", () => {
    const mapped = mapWisdom({
      id: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      kind: "thirukkural",
      content: "அன்பும் அறனும்",
      source_title: "திருக்குறள்",
      source_author: "வள்ளுவர்",
      language: "ta",
      translation: null,
      explanation: null,
      book_id: null,
      is_favorite: 1,
      created_at: "2026-12-18T10:00:00.000Z",
      updated_at: "2026-12-18T10:00:00.000Z"
    });
    expect(mapped.content).toBe("அன்பும் அறனும்");
    expect(wisdomToRow(mapped)[2]).toBe("அன்பும் அறனும்");
  });
});
