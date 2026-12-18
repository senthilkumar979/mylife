import { useCallback, useEffect, useState, useMemo } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { SurfaceCard } from "../components/SurfaceCard";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { spacing } from "../design/tokens";
import {
  createExpenseTransaction, updateExpenseTransaction, deleteExpenseTransaction, createExpenseCategory, archiveExpenseCategory, listExpenseCategories, listExpenseTransactions, listExpenseTransactionsForExport, getExpensePeriodSummary, getExpenseCategorySummary, upsertExpenseBudget, listExpenseBudgets, deleteExpenseBudget,
  type ExpenseCategory, type ExpenseCurrency, type ExpenseTransaction, type ExpenseType, type ExpensePeriodSummary, type ExpenseCategorySummary, type ExpenseBudget
} from "../database/repository";

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}


function shiftMonth(month: string, offset: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(year, monthNumber - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return { start: `${month}-01`, end: `${month}-${String(lastDay).padStart(2, "0")}` };
}

function monthLabel(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date(year, monthNumber - 1, 1));
}

function parseMinorUnits(value: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}


function csvCell(value: string | number | null): string {
  const raw = value == null ? "" : String(value);
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

function buildExpenseCsv(rows: Awaited<ReturnType<typeof listExpenseTransactionsForExport>>): string {
  const header = ["Date", "Type", "Amount", "Currency", "Category", "Note", "Transaction ID"];
  const records = rows.map(row => [
    row.occurred_on,
    row.type,
    (row.amount_minor / 100).toFixed(2),
    row.currency,
    row.category_name,
    row.description,
    row.id
  ]);
  return "\uFEFF" + [header, ...records].map(record => record.map(csvCell).join(",")).join("\r\n");
}

function formatMoney(minor: number, currency: ExpenseCurrency) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
}

export function ExpenseScreen() {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const db = useSQLiteContext();
  const [type, setType] = useState<ExpenseType>("expense");
  const [selectedMonth, setSelectedMonth] = useState(localDateKey().slice(0, 7));
  const [currency, setCurrency] = useState<ExpenseCurrency>("EUR");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [occurredOn, setOccurredOn] = useState(localDateKey());
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<ExpenseTransaction[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<ExpensePeriodSummary[]>([]);
  const [categorySummary, setCategorySummary] = useState<ExpenseCategorySummary[]>([]);
  const [previousSummary, setPreviousSummary] = useState<ExpensePeriodSummary[]>([]);
  const [filter, setFilter] = useState<"all" | ExpenseType>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [budgetCategoryId, setBudgetCategoryId] = useState<string | null>(null);
  const [budgets, setBudgets] = useState<ExpenseBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportStartDate, setExportStartDate] = useState(() => monthBounds(localDateKey().slice(0, 7)).start);
  const [exportEndDate, setExportEndDate] = useState(() => monthBounds(localDateKey().slice(0, 7)).end);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const bounds = monthBounds(selectedMonth);
      const previousBounds = monthBounds(shiftMonth(selectedMonth, -1));
      const [categoryRows, transactionRows, summaryRows, categoryRowsSummary, budgetRows, previousRows] = await Promise.all([
        listExpenseCategories(db),
        listExpenseTransactions(db, { type: filter === "all" ? undefined : filter, startDate: bounds.start, endDate: bounds.end }),
        getExpensePeriodSummary(db, bounds.start, bounds.end),
        getExpenseCategorySummary(db, bounds.start, bounds.end),
        listExpenseBudgets(db, selectedMonth),
        getExpensePeriodSummary(db, previousBounds.start, previousBounds.end)
      ]);
      setCategories(categoryRows);
      setTransactions(transactionRows);
      setMonthlySummary(summaryRows);
      setCategorySummary(categoryRowsSummary);
      setPreviousSummary(previousRows);
      setBudgets(budgetRows);
      setBudgetCategoryId(current => current && categoryRows.some(item => item.id === current && item.type === "expense" && !item.is_archived) ? current : categoryRows.find(item => item.type === "expense" && !item.is_archived)?.id ?? null);
      setCategoryId(current => categoryRows.some(item => item.id === current && item.type === type && !item.is_archived) ? current : categoryRows.find(item => item.type === type && !item.is_archived)?.id ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load expenses.");
    } finally { setLoading(false); }
  }, [db, type, filter, selectedMonth]);

  useEffect(() => { void refresh(); }, [refresh]);

  const save = async () => {
    const amountMinor = parseMinorUnits(amount);
    if (amountMinor == null) { setError("Enter an amount greater than zero with up to 2 decimal places."); return; }
    try {
      setSaving(true);
      const input = { type, amountMinor, currency, categoryId, description, occurredOn };
      if (editingId) await updateExpenseTransaction(db, editingId, input);
      else await createExpenseTransaction(db, input);
      resetForm();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save transaction.");
    } finally { setSaving(false); }
  };

  const resetForm = () => {
    setEditingId(null);
    setType("expense");
    setCurrency("EUR");
    setAmount("");
    setDescription("");
    setOccurredOn(localDateKey());
    setCategoryId(null);
  };

  const startEditing = (item: ExpenseTransaction) => {
    setEditingId(item.id);
    setType(item.type);
    setCurrency(item.currency);
    setAmount((item.amount_minor / 100).toFixed(2));
    setDescription(item.description ?? "");
    setOccurredOn(item.occurred_on);
    setCategoryId(item.category_id);
    setError(null);
  };

  const addCategory = async () => {
    try {
      await createExpenseCategory(db, { name: newCategoryName, type });
      setNewCategoryName("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add category.");
    }
  };

  const confirmArchiveCategory = (item: ExpenseCategory) => {
    Alert.alert("Archive category?", `"${item.name}" will be hidden for new transactions. Existing history is retained.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Archive", style: "destructive", onPress: () => {
        void archiveExpenseCategory(db, item.id).then(refresh).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to archive category."));
      } }
    ]);
  };

  const saveBudget = async () => {
    const amountMinor = parseMinorUnits(budgetAmount);
    if (!budgetCategoryId) { setError("Choose an expense category for this budget."); return; }
    if (amountMinor == null) { setError("Enter a budget greater than zero with up to 2 decimal places."); return; }
    try {
      await upsertExpenseBudget(db, { categoryId: budgetCategoryId, currency, month: selectedMonth, amountMinor });
      setBudgetAmount("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save budget.");
    }
  };

  const exportDateRange = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      setError(null);
      const rows = await listExpenseTransactionsForExport(db, exportStartDate.trim(), exportEndDate.trim());
      if (rows.length === 0) {
        setError("There are no transactions to export for this date range.");
        return;
      }
      if (!FileSystem.cacheDirectory) throw new Error("Temporary file storage is unavailable.");
      const filename = `mylife-expenses-${exportStartDate.trim()}-to-${exportEndDate.trim()}.csv`;
      const fileUri = `${FileSystem.cacheDirectory}${filename}`;
      const csv = buildExpenseCsv(rows);
      await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) throw new Error("Sharing is not available on this device.");
      await Sharing.shareAsync(fileUri, {
        mimeType: "text/csv",
        UTI: "public.comma-separated-values-text",
        dialogTitle: `Export expenses · ${exportStartDate.trim()} to ${exportEndDate.trim()}`
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to export expenses.");
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = (item: ExpenseTransaction) => {
    Alert.alert(
      "Delete transaction?",
      "This permanently removes the transaction from your local ledger.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => {
          void deleteExpenseTransaction(db, item.id)
            .then(async () => { if (editingId === item.id) resetForm(); await refresh(); })
            .catch(cause => setError(cause instanceof Error ? cause.message : "Unable to delete transaction."));
        } }
      ]
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>MYLIFE · MONEY</Text>
        <Text style={styles.title}>Expenses</Text>
        <Text style={styles.subtitle}>A clear record of money in and money out.</Text>

        <SurfaceCard style={styles.formCard} accent={colors.emerald}>
          <View style={styles.segmentRow}>
            {(["expense", "income"] as const).map(item => (
              <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: type === item }} onPress={() => setType(item)} style={[styles.segment, type === item && styles.segmentSelected]}>
                <Text style={[styles.segmentText, type === item && styles.segmentTextSelected]}>{item === "expense" ? "Expense" : "Income"}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>AMOUNT</Text>
          <View style={styles.amountRow}>
            <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.textMuted} style={styles.amountInput} accessibilityLabel="Amount" />
            <View style={styles.currencyRow}>
              {(["EUR", "INR"] as const).map(item => (
                <Pressable key={item} onPress={() => setCurrency(item)} style={[styles.currencyChip, currency === item && styles.currencyChipSelected]}>
                  <Text style={[styles.currencyText, currency === item && styles.currencyTextSelected]}>{item}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Text style={styles.fieldLabel}>CATEGORY</Text>
          <View style={styles.categoryRow}>
            {categories.filter(item => item.type === type && !item.is_archived).map(item => (
              <Pressable key={item.id} onPress={() => setCategoryId(item.id)} style={[styles.categoryChip, categoryId === item.id && styles.categoryChipSelected]}>
                <Text style={[styles.categoryText, categoryId === item.id && styles.categoryTextSelected]}>{item.name}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.inlineAddRow}>
            <TextInput value={newCategoryName} onChangeText={setNewCategoryName} placeholder={`New ${type} category`} placeholderTextColor={colors.textMuted} style={[styles.input, styles.inlineInput]} maxLength={40} />
            <Pressable onPress={() => void addCategory()} style={styles.smallButton}><Text style={styles.smallButtonText}>Add</Text></Pressable>
          </View>
          {categories.filter(item => item.type === type && !item.is_archived && !item.is_builtin).map(item => (
            <View key={item.id} style={styles.manageCategoryRow}>
              <Text style={styles.categoryText}>{item.name}</Text>
              <Pressable onPress={() => confirmArchiveCategory(item)}><Text style={styles.deleteText}>Archive</Text></Pressable>
            </View>
          ))}
          <Text style={styles.fieldLabel}>DATE · YYYY-MM-DD</Text>
          <TextInput value={occurredOn} onChangeText={setOccurredOn} placeholder="YYYY-MM-DD" autoCapitalize="none" style={styles.input} />
          <Text style={styles.fieldLabel}>NOTE (OPTIONAL)</Text>
          <TextInput value={description} onChangeText={setDescription} placeholder="What was this for?" placeholderTextColor={colors.textMuted} style={styles.input} maxLength={300} />
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void save()} style={[styles.saveButton, saving && styles.disabled]}>
            <Text style={styles.saveButtonText}>{saving ? "Saving…" : editingId ? "Save changes" : "Add transaction"}</Text>
          </Pressable>
          {editingId ? <Pressable onPress={resetForm} style={styles.cancelEdit}><Text style={styles.cancelEditText}>Cancel editing</Text></Pressable> : null}
        </SurfaceCard>

        <View style={styles.monthNavigator}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setSelectedMonth(month => shiftMonth(month, -1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>‹</Text></Pressable>
          <View style={styles.monthTitleWrap}>
            <Text style={styles.summaryHeading}>{monthLabel(selectedMonth)}</Text>
            {selectedMonth === localDateKey().slice(0, 7) ? <Text style={styles.currentMonthLabel}>CURRENT MONTH</Text> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Next month" disabled={selectedMonth >= localDateKey().slice(0, 7)} onPress={() => setSelectedMonth(month => shiftMonth(month, 1))} style={[styles.monthArrow, selectedMonth >= localDateKey().slice(0, 7) && styles.disabled]}><Text style={styles.monthArrowText}>›</Text></Pressable>
        </View>
        <View style={styles.exportCard}>
          <Text style={styles.breakdownTitle}>Export transactions</Text>
          <Text style={styles.exportHint}>Choose an inclusive date range. EUR and INR remain separate in the CSV.</Text>
          <View style={styles.exportDateRow}>
            <View style={styles.exportDateField}>
              <Text style={styles.fieldLabel}>FROM · YYYY-MM-DD</Text>
              <TextInput
                value={exportStartDate}
                onChangeText={setExportStartDate}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                style={styles.input}
                accessibilityLabel="Export start date"
              />
            </View>
            <View style={styles.exportDateField}>
              <Text style={styles.fieldLabel}>TO · YYYY-MM-DD</Text>
              <TextInput
                value={exportEndDate}
                onChangeText={setExportEndDate}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                style={styles.input}
                accessibilityLabel="Export end date"
              />
            </View>
          </View>
          <Pressable accessibilityRole="button" disabled={exporting} onPress={() => void exportDateRange()} style={[styles.exportButton, exporting && styles.disabled]}>
            <Text style={styles.exportButtonText}>{exporting ? "Preparing CSV…" : "Export date range as CSV"}</Text>
          </Pressable>
        </View>
        <View style={styles.summaryGrid}>
          {(["EUR", "INR"] as const).map(code => {
            const spent = monthlySummary.find(row => row.currency === code && row.type === "expense");
            const earned = monthlySummary.find(row => row.currency === code && row.type === "income");
            return (
              <View key={code} style={styles.summaryCard}>
                <Text style={styles.summaryCurrency}>{code}</Text>
                <Text style={styles.summaryAmount}>{formatMoney(spent?.totalMinor ?? 0, code)}</Text>
                <Text style={styles.summaryLabel}>Spent</Text>
                <Text style={styles.summaryIncome}>{formatMoney(earned?.totalMinor ?? 0, code)} received</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.comparisonCard}>
          <Text style={styles.breakdownTitle}>Compared with previous month</Text>
          {(["EUR", "INR"] as const).map(code => {
            const current = monthlySummary.find(row => row.currency === code && row.type === "expense")?.totalMinor ?? 0;
            const previous = previousSummary.find(row => row.currency === code && row.type === "expense")?.totalMinor ?? 0;
            const difference = current - previous;
            const percent = previous > 0 ? Math.round((difference / previous) * 100) : null;
            return (
              <View key={code} style={styles.comparisonRow}>
                <Text style={styles.summaryCurrency}>{code}</Text>
                <View style={styles.transactionCopy}>
                  <Text style={styles.transactionTitle}>{difference > 0 ? "+" : difference < 0 ? "−" : ""}{formatMoney(Math.abs(difference), code)}</Text>
                  <Text style={styles.transactionMeta}>{previous === 0 ? (current === 0 ? "No spending in either month" : "No spending in previous month") : `${Math.abs(percent ?? 0)}% ${difference > 0 ? "higher" : difference < 0 ? "lower" : "unchanged"} than previous month`}</Text>
                </View>
              </View>
            );
          })}
        </View>
        <View style={styles.budgetCard}>
          <Text style={styles.breakdownTitle}>Monthly category budgets</Text>
          <Text style={styles.budgetHint}>Set a spending limit for {monthLabel(selectedMonth)} · {currency}</Text>
          <View style={styles.categoryRow}>
            {categories.filter(item => item.type === "expense" && !item.is_archived).map(item => (
              <Pressable key={item.id} onPress={() => setBudgetCategoryId(item.id)} style={[styles.categoryChip, budgetCategoryId === item.id && styles.categoryChipSelected]}>
                <Text style={[styles.categoryText, budgetCategoryId === item.id && styles.categoryTextSelected]}>{item.name}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.inlineAddRow}>
            <TextInput value={budgetAmount} onChangeText={setBudgetAmount} keyboardType="decimal-pad" placeholder="Budget amount" placeholderTextColor={colors.textMuted} style={[styles.input, styles.inlineInput]} />
            <Pressable onPress={() => void saveBudget()} style={styles.smallButton}><Text style={styles.smallButtonText}>Save</Text></Pressable>
          </View>
          {budgets.filter(item => item.currency === currency).map(item => {
            const ratio = item.amount_minor > 0 ? item.spent_minor / item.amount_minor : 0;
            return (
              <View key={item.id} style={styles.budgetItem}>
                <View style={styles.budgetItemHeader}>
                  <Text style={styles.transactionTitle}>{item.category_name}</Text>
                  <Text style={styles.transactionMeta}>{formatMoney(item.spent_minor, item.currency)} / {formatMoney(item.amount_minor, item.currency)}</Text>
                </View>
                <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(ratio, 1) * 100}%`, backgroundColor: ratio > 1 ? colors.danger : colors.emerald }]} /></View>
                <View style={styles.budgetItemHeader}>
                  <Text style={[styles.transactionMeta, ratio > 1 && styles.overBudget]}>{ratio > 1 ? "Over budget" : `${Math.round(ratio * 100)}% used`}</Text>
                  <Pressable onPress={() => Alert.alert("Delete budget?", "This removes the budget limit, not transactions.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => { void deleteExpenseBudget(db, item.id).then(refresh).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to delete budget.")); } }])}><Text style={styles.deleteText}>Remove</Text></Pressable>
                </View>
              </View>
            );
          })}
          {budgets.filter(item => item.currency === currency).length === 0 ? <Text style={styles.empty}>No {currency} budgets for this month yet.</Text> : null}
        </View>

        {categorySummary.some(row => row.type === "expense") ? (
          <View style={styles.breakdownCard}>
            <Text style={styles.breakdownTitle}>Spending by category</Text>
            {categorySummary.filter(row => row.type === "expense").map(row => (
              <View key={`${row.currency}-${row.category_id ?? "none"}`} style={styles.breakdownRow}>
                <View style={styles.transactionCopy}>
                  <Text style={styles.transactionTitle}>{row.category_name}</Text>
                  <Text style={styles.transactionMeta}>{row.transaction_count} transactions · {row.currency}</Text>
                </View>
                <Text style={styles.transactionAmount}>{formatMoney(row.total_minor, row.currency)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          <View style={styles.filterRow}>
            {(["all", "expense", "income"] as const).map(item => (
              <Pressable key={item} onPress={() => setFilter(item)} style={[styles.filterChip, filter === item && styles.filterChipSelected]}>
                <Text style={[styles.filterText, filter === item && styles.filterTextSelected]}>{item === "all" ? "All" : item === "expense" ? "Out" : "In"}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator color={colors.violet} style={styles.loader} /> : (
          <FlatList
            scrollEnabled={false}
            data={transactions}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.transactionList}
            ListEmptyComponent={<Text style={styles.empty}>No transactions yet. Add your first entry above.</Text>}
            renderItem={({ item }) => {
              const category = categories.find(row => row.id === item.category_id);
              return (
                <View style={styles.transactionRow}>
                  <View style={styles.transactionCopy}>
                    <Text style={styles.transactionTitle}>{item.description || category?.name || "Transaction"}</Text>
                    <Text style={styles.transactionMeta}>{category?.name ?? "Uncategorised"} · {item.occurred_on}</Text>
                  </View>
                  <View style={styles.transactionActions}>
                    <Text style={[styles.transactionAmount, item.type === "income" && styles.incomeAmount]}>{item.type === "income" ? "+" : "−"}{formatMoney(item.amount_minor, item.currency)}</Text>
                    <View style={styles.actionRow}>
                      <Pressable accessibilityRole="button" onPress={() => startEditing(item)}><Text style={styles.actionText}>Edit</Text></Pressable>
                      <Pressable accessibilityRole="button" onPress={() => confirmDelete(item)}><Text style={styles.deleteText}>Delete</Text></Pressable>
                    </View>
                  </View>
                </View>
              );
            }}
          />
        )}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 18, paddingBottom: 36 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: colors.ink, fontSize: 32, fontWeight: "800", marginTop: 7, letterSpacing: -0.7 },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 5, marginBottom: 18 },
  formCard: { padding: 17, gap: 12, borderRadius: radii.card },
  segmentRow: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: radii.control, padding: 4, marginBottom: 7 },
  segment: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10, minHeight: 42, borderRadius: radii.control - 3 },
  segmentSelected: { backgroundColor: colors.surface },
  segmentText: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  segmentTextSelected: { color: colors.ink },
  fieldLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1, marginTop: 5 },
  amountRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  amountInput: { flex: 1, color: colors.ink, fontSize: 30, fontWeight: "800", paddingVertical: 7, letterSpacing: -0.5 },
  currencyRow: { flexDirection: "row", gap: 5 },
  currencyChip: { minHeight: 40, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
  currencyChipSelected: { backgroundColor: colors.violetSoft },
  currencyText: { color: colors.textMuted, fontSize: 10, fontWeight: "800" },
  currencyTextSelected: { color: colors.violet },
  categoryRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  categoryChip: { minHeight: 38, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
  categoryChipSelected: { backgroundColor: colors.emeraldSoft },
  categoryText: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  categoryTextSelected: { color: colors.emerald },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 13, paddingVertical: 12, color: colors.ink, fontSize: 14, backgroundColor: colors.canvas },
  saveButton: { minHeight: 49, backgroundColor: colors.brand, borderRadius: radii.control, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 13, marginTop: 6 },
  saveButtonText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  cancelEdit: { alignItems: "center", paddingVertical: 8 },
  cancelEditText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  summaryHeading: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 23, marginBottom: 11 },
  monthNavigator: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 22, marginBottom: 9 },
  monthTitleWrap: { alignItems: "center", flex: 1 },
  monthArrow: { width: 44, height: 44, borderRadius: radii.control, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  monthArrowText: { color: colors.ink, fontSize: 26, lineHeight: 30 },
  currentMonthLabel: { color: colors.violet, fontSize: 8, fontWeight: "800", letterSpacing: 1.2, marginTop: 2 },
  comparisonCard: { backgroundColor: colors.surface, borderRadius: radii.card - 4, padding: 16, marginTop: 13, gap: 13, borderWidth: 1, borderColor: colors.border },
  comparisonRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  exportCard: { backgroundColor: colors.surface, borderRadius: radii.card - 4, padding: 16, marginBottom: 11, gap: 11, borderWidth: 1, borderColor: colors.border },
  exportHint: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  exportDateRow: { flexDirection: "row", gap: 8 },
  exportDateField: { flex: 1, gap: 5 },
  exportButton: { backgroundColor: colors.violetSoft, borderRadius: 11, paddingVertical: 11, alignItems: "center", marginTop: 2 },
  exportButtonText: { color: colors.violet, fontSize: 11, fontWeight: "800" },
  summaryGrid: { flexDirection: "row", gap: 9 },
  summaryCard: { flex: 1, backgroundColor: colors.surface, borderRadius: radii.card - 5, padding: 14, borderWidth: 1, borderColor: colors.border },
  summaryCurrency: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  summaryAmount: { color: colors.ink, fontSize: 19, fontWeight: "800", marginTop: 8, letterSpacing: -0.3 },
  summaryLabel: { color: colors.textMuted, fontSize: 9, marginTop: 2 },
  summaryIncome: { color: colors.emerald, fontSize: 10, fontWeight: "700", marginTop: 8 },
  breakdownCard: { backgroundColor: colors.surface, borderRadius: radii.card - 4, padding: 16, marginTop: 11, gap: 13, borderWidth: 1, borderColor: colors.border },
  breakdownTitle: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  breakdownRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  budgetCard: { backgroundColor: colors.surface, borderRadius: radii.card - 4, padding: 16, marginTop: 17, gap: 12, borderWidth: 1, borderColor: colors.border },
  budgetHint: { color: colors.textMuted, fontSize: 10 },
  inlineAddRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 },
  inlineInput: { flex: 1 },
  smallButton: { minHeight: 44, justifyContent: "center", backgroundColor: colors.brand, borderRadius: radii.control, paddingHorizontal: 16, paddingVertical: 11 },
  smallButtonText: { color: colors.white, fontSize: 10, fontWeight: "800" },
  manageCategoryRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 5 },
  budgetItem: { gap: 7, paddingTop: 8 },
  budgetItemHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  progressTrack: { height: 7, borderRadius: 5, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  progressFill: { height: 7, borderRadius: 5 },
  overBudget: { color: colors.danger, fontWeight: "800" },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 25, marginBottom: 11, gap: 10 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  filterRow: { flexDirection: "row", gap: 5 },
  filterChip: { minHeight: 38, justifyContent: "center", paddingHorizontal: 11, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
  filterChipSelected: { backgroundColor: colors.violetSoft },
  filterText: { color: colors.textMuted, fontSize: 9, fontWeight: "700" },
  filterTextSelected: { color: colors.violet },
  transactionList: { gap: 10, paddingBottom: 8 },
  transactionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: colors.surface, borderRadius: radii.card - 5, padding: 15, borderWidth: 1, borderColor: colors.border },
  transactionCopy: { flex: 1, gap: 4 },
  transactionTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  transactionMeta: { color: colors.textMuted, fontSize: 9 },
  transactionAmount: { color: colors.danger, fontSize: 12, fontWeight: "800" },
  transactionActions: { alignItems: "flex-end", gap: 8 },
  actionRow: { flexDirection: "row", gap: 12 },
  actionText: { color: colors.violet, fontSize: 10, fontWeight: "800" },
  deleteText: { color: colors.danger, fontSize: 10, fontWeight: "800" },
  incomeAmount: { color: colors.emerald },
  empty: { color: colors.textMuted, textAlign: "center", paddingVertical: 22, fontSize: 11 },
  error: { color: colors.danger, fontSize: 11, marginTop: 8 },
  loader: { marginVertical: 16 }
});
}

