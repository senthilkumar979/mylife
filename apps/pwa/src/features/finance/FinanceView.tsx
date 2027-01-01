"use client";

import { useMemo, useState } from "react";
import { CircleDollarSign, IndianRupee, X } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { FinanceSheet } from "@/features/finance/FinanceSheet";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow, monthKey, todayLocalDate } from "@/lib/dates";
import { formatMinorUnits, parseMinorUnits, type CurrencyCode } from "@/lib/money";
import { portableInput } from "@/lib/records/portable";
import { numberOf, portableRecords, portableValue, textOf } from "@/lib/records/query";
import { transactionSchema } from "@/lib/schemas";

export function FinanceView() {
  const { records, save, remove } = useWorkspace();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("EUR");
  const [categoryId, setCategoryId] = useState("");
  const [budget, setBudget] = useState("");
  const [recurring, setRecurring] = useState(false);
  const month = monthKey(todayLocalDate());
  const categories = portableRecords(records, "expenseCategories").filter(item => item.scope === "family" && portableValue(item).isArchived !== true);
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
    const selectedCategory = categories.find(item => item.remoteId === categoryId);
    if (!amountMinor || !selectedCategory) return;
    const categoryName = textOf(portableValue(selectedCategory).name, "Uncategorised");
    const parsed = transactionSchema.safeParse({ type, amountMinor, currency, categoryId, occurredOn: todayLocalDate(), recurring });
    if (!parsed.success) return;
    await save(portableInput("expenseTransactions", { ...parsed.data, categoryName, id: crypto.randomUUID(), createdAt: isoNow() }));
    setAmount("");
    setOpen(false);
  }

  async function addBudget() {
    const amountMinor = parseMinorUnits(budget);
    const selectedCategory = categories.find(item => item.remoteId === categoryId);
    if (!amountMinor || !selectedCategory) return;
    await save(portableInput("budgets", { id: crypto.randomUUID(), categoryName: textOf(portableValue(selectedCategory).name, "Uncategorised"), amountMinor, currency, month, createdAt: isoNow() }));
    setBudget("");
    setOpen(false);
  }

  const status = `This month · EUR out ${formatMinorUnits(totals.EUR.expense, "EUR")} · INR out ${formatMinorUnits(totals.INR.expense, "INR")}`;

  function openFinanceSheet() {
    setCategoryId(categories[0]?.remoteId ?? "");
    setOpen(true);
  }

  return (
    <>
      <PageHeader eyebrow="This month" title="Finance" status={status} action={<button className="primary-button" type="button" onClick={openFinanceSheet}>Add</button>} />
      <div className="summary-grid">
        <article className="summary-card tone-sage"><span className="icon-tile tone-sage"><CircleDollarSign size={18} /></span><strong>{formatMinorUnits(totals.EUR.expense, "EUR")}</strong><span>EUR spent · in {formatMinorUnits(totals.EUR.income, "EUR")}</span></article>
        <article className="summary-card tone-fern"><span className="icon-tile tone-fern"><IndianRupee size={18} /></span><strong>{formatMinorUnits(totals.INR.expense, "INR")}</strong><span>INR spent · in {formatMinorUnits(totals.INR.income, "INR")}</span></article>
      </div>
      {transactions.length === 0 ? <EmptyState title="No transactions yet" action="Income and expenses stay in EUR or INR, never mixed." cta={<button className="text-button" type="button" onClick={openFinanceSheet}>Add transaction</button>} /> : (
        <Group title="Ledger" tone="sage">{transactions.map(item => {
          const value = portableValue(item);
          const code = value.currency === "INR" ? "INR" : "EUR";
          const matched = categories.find(categoryItem => categoryItem.remoteId === value.categoryId || portableValue(categoryItem).id === value.categoryId);
          const categoryName = textOf(value.categoryName, matched ? textOf(portableValue(matched).name, "Uncategorised") : "Uncategorised");
          const income = value.type === "income";
          return (
            <div className="row" key={item.id}>
              <div className="row-main">
                <div className={`row-title ${income ? "money-in" : "money-out"}`}>{income ? "+" : "−"}{formatMinorUnits(numberOf(value.amountMinor), code)}</div>
                <div className="row-meta">{textOf(value.occurredOn)} · {value.recurring === true ? "Recurring · " : ""}{categoryName}</div>
              </div>
              <button className="icon-button" type="button" aria-label="Delete transaction" onClick={() => void confirm("Delete this transaction?").then(ok => { if (ok) void remove(item); })}><X size={16} /></button>
            </div>
          );
        })}</Group>
      )}
      {budgets.length > 0 ? <Group title="Budgets" tone="fern">{budgets.map(item => { const value = portableValue(item); const code = value.currency === "INR" ? "INR" : "EUR"; return <div className="row" key={item.id}><div className="row-main"><div className="row-title">{formatMinorUnits(numberOf(value.amountMinor), code)}</div><div className="row-meta">{textOf(value.month)} · {textOf(value.categoryName, "General")}</div></div></div>; })}</Group> : null}
      <FinanceSheet open={open} type={type} amount={amount} currency={currency} categoryId={categoryId} categories={categories.map(item => ({ id: item.remoteId, name: textOf(portableValue(item).name, "Category") }))} budget={budget} recurring={recurring} onClose={() => setOpen(false)} onType={setType} onAmount={setAmount} onCurrency={setCurrency} onCategory={setCategoryId} onBudget={setBudget} onRecurring={setRecurring} onSaveTransaction={() => void addTransaction()} onSaveBudget={() => void addBudget()} />
    </>
  );
}
