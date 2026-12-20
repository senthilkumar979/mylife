export type CurrencyCode = "EUR" | "INR";

export function parseMinorUnits(input: string): number | null {
  const trimmed = input.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isInteger(cents) || cents <= 0) return null;
  return cents;
}

export function formatMinorUnits(amount: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat("en-BE", { style: "currency", currency }).format(amount / 100);
}
