import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { SurfaceCard } from "../components/SurfaceCard";
import { colors, spacing } from "../design/tokens";
import {
  createExpenseTransaction, updateExpenseTransaction, deleteExpenseTransaction, listExpenseCategories, listExpenseTransactions, getExpensePeriodSummary, getExpenseCategorySummary,
  type ExpenseCategory, type ExpenseCurrency, type ExpenseTransaction, type ExpenseType, type ExpensePeriodSummary, type ExpenseCategorySummary
} from "../database/repository";

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseMinorUnits(value: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function formatMoney(minor: number, currency: ExpenseCurrency) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
}

export function ExpenseScreen() {
  const db = useSQLiteContext();
  const [type, setType] = useState<ExpenseType>("expense");
  const [currency, setCurrency] = useState<ExpenseCurrency>("EUR");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [occurredOn, setOccurredOn] = useState(localDateKey());
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<ExpenseTransaction[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<ExpensePeriodSummary[]>([]);
  const [categorySummary, setCategorySummary] = useState<ExpenseCategorySummary[]>([]);
  const [filter, setFilter] = useState<"all" | ExpenseType>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const today = localDateKey();
      const monthStart = `${today.slice(0, 7)}-01`;
      const [categoryRows, transactionRows, summaryRows, categoryRowsSummary] = await Promise.all([
        listExpenseCategories(db),
        listExpenseTransactions(db, { type: filter === "all" ? undefined : filter }),
        getExpensePeriodSummary(db, monthStart, today),
        getExpenseCategorySummary(db, monthStart, today)
      ]);
      setCategories(categoryRows);
      setTransactions(transactionRows);
      setMonthlySummary(summaryRows);
      setCategorySummary(categoryRowsSummary);
      setCategoryId(current => categoryRows.some(item => item.id === current && item.type === type && !item.is_archived) ? current : categoryRows.find(item => item.type === type && !item.is_archived)?.id ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load expenses.");
    } finally { setLoading(false); }
  }, [db, type, filter]);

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
          <Text style={styles.fieldLabel}>DATE · YYYY-MM-DD</Text>
          <TextInput value={occurredOn} onChangeText={setOccurredOn} placeholder="YYYY-MM-DD" autoCapitalize="none" style={styles.input} />
          <Text style={styles.fieldLabel}>NOTE (OPTIONAL)</Text>
          <TextInput value={description} onChangeText={setDescription} placeholder="What was this for?" placeholderTextColor={colors.textMuted} style={styles.input} maxLength={300} />
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void save()} style={[styles.saveButton, saving && styles.disabled]}>
            <Text style={styles.saveButtonText}>{saving ? "Saving…" : editingId ? "Save changes" : "Add transaction"}</Text>
          </Pressable>
          {editingId ? <Pressable onPress={resetForm} style={styles.cancelEdit}><Text style={styles.cancelEditText}>Cancel editing</Text></Pressable> : null}
        </SurfaceCard>

        <Text style={styles.summaryHeading}>This month · {localDateKey().slice(0, 7)}</Text>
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 22, paddingBottom: 28 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginTop: 7 },
  subtitle: { color: colors.textMuted, fontSize: 12, marginTop: 5, marginBottom: 18 },
  formCard: { padding: 15, gap: 9 },
  segmentRow: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 4, marginBottom: 5 },
  segment: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
  segmentSelected: { backgroundColor: colors.white },
  segmentText: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  segmentTextSelected: { color: colors.ink },
  fieldLabel: { color: colors.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 0.9, marginTop: 4 },
  amountRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  amountInput: { flex: 1, color: colors.ink, fontSize: 27, fontWeight: "800", paddingVertical: 5 },
  currencyRow: { flexDirection: "row", gap: 5 },
  currencyChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9, backgroundColor: colors.surfaceMuted },
  currencyChipSelected: { backgroundColor: colors.violetSoft },
  currencyText: { color: colors.textMuted, fontSize: 10, fontWeight: "800" },
  currencyTextSelected: { color: colors.violet },
  categoryRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  categoryChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.surfaceMuted },
  categoryChipSelected: { backgroundColor: colors.emeraldSoft },
  categoryText: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  categoryTextSelected: { color: colors.emerald },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 10, color: colors.ink, fontSize: 12, backgroundColor: colors.white },
  saveButton: { backgroundColor: colors.ink, borderRadius: 11, alignItems: "center", paddingVertical: 13, marginTop: 5 },
  saveButtonText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  cancelEdit: { alignItems: "center", paddingVertical: 8 },
  cancelEditText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  summaryHeading: { color: colors.ink, fontSize: 15, fontWeight: "800", marginTop: 20, marginBottom: 9 },
  summaryGrid: { flexDirection: "row", gap: 9 },
  summaryCard: { flex: 1, backgroundColor: colors.white, borderRadius: 13, padding: 12, borderWidth: 1, borderColor: colors.border },
  summaryCurrency: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  summaryAmount: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 7 },
  summaryLabel: { color: colors.textMuted, fontSize: 9, marginTop: 2 },
  summaryIncome: { color: colors.emerald, fontSize: 10, fontWeight: "700", marginTop: 8 },
  breakdownCard: { backgroundColor: colors.white, borderRadius: 14, padding: 13, marginTop: 10, gap: 11 },
  breakdownTitle: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  breakdownRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 23, marginBottom: 10 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  filterRow: { flexDirection: "row", gap: 5 },
  filterChip: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 15, backgroundColor: colors.surfaceMuted },
  filterChipSelected: { backgroundColor: colors.violetSoft },
  filterText: { color: colors.textMuted, fontSize: 9, fontWeight: "700" },
  filterTextSelected: { color: colors.violet },
  transactionList: { gap: 8 },
  transactionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: colors.white, borderRadius: 12, padding: 13 },
  transactionCopy: { flex: 1, gap: 4 },
  transactionTitle: { color: colors.ink, fontSize: 12, fontWeight: "800" },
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
