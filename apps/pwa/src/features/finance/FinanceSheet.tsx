"use client";

import { Sheet } from "@/components/ui/Sheet";
import { Segmented } from "@/components/ui/Segmented";
import type { CurrencyCode } from "@/lib/money";

interface FinanceSheetProps {
  open: boolean;
  type: "income" | "expense";
  amount: string;
  currency: CurrencyCode;
  category: string;
  budget: string;
  recurring: boolean;
  onClose: () => void;
  onType: (value: "income" | "expense") => void;
  onAmount: (value: string) => void;
  onCurrency: (value: CurrencyCode) => void;
  onCategory: (value: string) => void;
  onBudget: (value: string) => void;
  onRecurring: (value: boolean) => void;
  onSaveTransaction: () => void;
  onSaveBudget: () => void;
}

export function FinanceSheet(props: FinanceSheetProps) {
  return (
    <Sheet open={props.open} title="Add to ledger" onClose={props.onClose}>
      <form className="sheet-form" onSubmit={event => { event.preventDefault(); props.onSaveTransaction(); }}>
        <Segmented label="Transaction type" value={props.type} onChange={props.onType} options={[{ id: "expense", label: "Expense" }, { id: "income", label: "Income" }]} />
        <label>Amount<input value={props.amount} onChange={event => props.onAmount(event.target.value)} placeholder="12.50" inputMode="decimal" /></label>
        <label>Currency<select value={props.currency} onChange={event => props.onCurrency(event.target.value as CurrencyCode)}><option value="EUR">EUR</option><option value="INR">INR</option></select></label>
        <label>Category<input value={props.category} onChange={event => props.onCategory(event.target.value)} /></label>
        <label className="row check-row"><input type="checkbox" checked={props.recurring} onChange={event => props.onRecurring(event.target.checked)} /> Recurring monthly</label>
        <button className="primary-button wide" type="submit">Add transaction</button>
      </form>
      <form className="sheet-form budget-form" onSubmit={event => { event.preventDefault(); props.onSaveBudget(); }}>
        <label>Monthly budget<input value={props.budget} onChange={event => props.onBudget(event.target.value)} placeholder="200.00" inputMode="decimal" /></label>
        <button className="secondary-button wide" type="submit">Save budget</button>
      </form>
    </Sheet>
  );
}
