"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow, monthKey, todayLocalDate } from "@/lib/dates";
import { formatMinorUnits, parseMinorUnits, type CurrencyCode } from "@/lib/money";
import { portableInput } from "@/lib/records/portable";
import { numberOf, portableRecords, portableValue, textOf } from "@/lib/records/query";
import { transactionSchema } from "@/lib/schemas";

export function FinanceView() {
  const { records, save, remove } = useWorkspace();
  const [type, setType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("EUR");
  const [category, setCategory] = useState("General");
  const [budget, setBudget] = useState("");
  const [recurring, setRecurring] = useState(false);
  const month = monthKey(todayLocalDate());
  const categories = portableRecords(records, "expenseCategories");
  const transactions = portableRecords(records, "expenseTransactions");
  const budgets = portableRecords(records, "budgets");

  const totals = useMemo(() => {
    const result = { EUR: { income: 0, expense: 0 }, INR: { income: 0, expense: 0 } };
    for (const item of transactions) {
      const value = portableValue(item);
      if (!textOf(value.occurredOn).startsWith(month)) continue;
      const code = value.currency === "INR" ? "INR" : "EUR";
      const key = value.type === "income" ? "income" : "expense";
      result[code][key] += numberOf(value.amountMinor);
    }
    return result;
  }, [transactions, month]);

  async function addTransaction() {
    const amountMinor = parseMinorUnits(amount);
    if (!amountMinor) return;
    let categoryId = categories.find(item => textOf(portableValue(item).name) === category)?.remoteId;
    if (!categoryId) {
      categoryId = crypto.randomUUID();
      await save(portableInput("expenseCategories", { id: categoryId, name: category, type, isArchived: false, createdAt: isoNow() }));
    }
    const parsed = transactionSchema.safeParse({ type, amountMinor, currency, categoryId, occurredOn: todayLocalDate(), recurring });
    if (!parsed.success) return;
    await save(portableInput("expenseTransactions", { ...parsed.data, categoryName: category, id: crypto.randomUUID(), createdAt: isoNow() }));
    setAmount("");
  }

  async function addBudget() {
    const amountMinor = parseMinorUnits(budget);
    if (!amountMinor) return;
    await save(portableInput("budgets", { id: crypto.randomUUID(), categoryName: category, amountMinor, currency, month, createdAt: isoNow() }));
    setBudget("");
  }

  return (
    <>
      <PageHeader eyebrow="Personal ledger" title="Income, spending, budgets." />
      <section className="panel panel-pad">
        <p className="muted small">EUR in {formatMinorUnits(totals.EUR.income, "EUR")} / out {formatMinorUnits(totals.EUR.expense, "EUR")} · INR in {formatMinorUnits(totals.INR.income, "INR")} / out {formatMinorUnits(totals.INR.expense, "INR")}</p>
        <form className="form-grid" onSubmit={event => { event.preventDefault(); void addTransaction(); }}>
          <label>Type<select value={type} onChange={event => setType(event.target.value as typeof type)}><option value="expense">Expense</option><option value="income">Income</option></select></label>
          <label>Amount<input value={amount} onChange={event => setAmount(event.target.value)} placeholder="12.50" /></label>
          <label>Currency<select value={currency} onChange={event => setCurrency(event.target.value as CurrencyCode)}><option value="EUR">EUR</option><option value="INR">INR</option></select></label>
          <label>Category<input value={category} onChange={event => setCategory(event.target.value)} /></label>
          <label className="row"><input type="checkbox" checked={recurring} onChange={event => setRecurring(event.target.checked)} /> Recurring monthly</label>
          <button className="primary-button" type="submit">Add transaction</button>
        </form>
        <form className="form-grid" onSubmit={event => { event.preventDefault(); void addBudget(); }}>
          <label>Monthly budget<input value={budget} onChange={event => setBudget(event.target.value)} placeholder="200.00" /></label>
          <button className="secondary-button" type="submit">Save budget</button>
        </form>
        {transactions.length === 0 ? <EmptyState title="No transactions yet." action="Add income or an expense. EUR and INR stay separate." /> : (
          <div className="list" style={{ marginTop: 16 }}>{transactions.map(item => {
            const value = portableValue(item);
            const code = value.currency === "INR" ? "INR" : "EUR";
            const matched = categories.find(categoryItem => categoryItem.remoteId === value.categoryId || portableValue(categoryItem).id === value.categoryId);
            const categoryName = textOf(value.categoryName, matched ? textOf(portableValue(matched).name, "Uncategorised") : "Uncategorised");
            return <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(value.type)} · {formatMinorUnits(numberOf(value.amountMinor), code)}</div><div className="row-meta">{textOf(value.occurredOn)} · {value.recurring === true ? "Recurring · " : ""}{categoryName}</div></div><button className="icon-button" aria-label="Delete transaction" onClick={() => void remove(item)}>×</button></div>;
          })}</div>
        )}
        {budgets.length > 0 ? <div className="list" style={{ marginTop: 16 }}>{budgets.map(item => { const value = portableValue(item); const code = value.currency === "INR" ? "INR" : "EUR"; return <div className="row" key={item.id}><div className="row-main"><div className="row-title">Budget {textOf(value.month)} · {formatMinorUnits(numberOf(value.amountMinor), code)}</div><div className="row-meta">{textOf(value.categoryName, "General")}</div></div></div>; })}</div> : null}
      </section>
    </>
  );
}
