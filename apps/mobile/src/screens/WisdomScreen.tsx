import { useCallback, useEffect, useState, useMemo } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";
import { createWisdomItem, deleteWisdomItem, listBooks, listWisdomItems, setWisdomFavorite, updateWisdomItem, type Book, type WisdomItem, type WisdomItemInput, type WisdomKind } from "../database/repository";

const kinds: { value: WisdomKind; label: string }[] = [
  { value: "quote", label: "Quote" },
  { value: "thirukkural", label: "Thirukkural" },
  { value: "lesson", label: "Personal lesson" }
];
type Draft = { kind: WisdomKind; content: string; sourceTitle: string; sourceAuthor: string; language: string; translation: string; explanation: string; bookId: string | null };
type DraftTextKey = "content" | "sourceTitle" | "sourceAuthor" | "language" | "translation" | "explanation";
const emptyDraft: Draft = { kind: "quote", content: "", sourceTitle: "", sourceAuthor: "", language: "en", translation: "", explanation: "", bookId: null };

export function WisdomScreen() {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const db = useSQLiteContext();
  const [items, setItems] = useState<WisdomItem[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [rows, bookRows] = await Promise.all([
        listWisdomItems(db, { search, favoritesOnly }),
        listBooks(db)
      ]);
      setItems(rows);
      setBooks(bookRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load wisdom.");
    } finally { setLoading(false); }
  }, [db, search, favoritesOnly]);

  useEffect(() => { void refresh(); }, [refresh]);

  const save = async () => {
    if (saving) return;
    try {
      setSaving(true);
      const input: WisdomItemInput = {
        kind: draft.kind, content: draft.content, sourceTitle: draft.sourceTitle,
        sourceAuthor: draft.sourceAuthor, language: draft.language,
        translation: draft.translation, explanation: draft.explanation, bookId: draft.bookId
      };
      if (editingId) await updateWisdomItem(db, editingId, input);
      else await createWisdomItem(db, input);
      setDraft(emptyDraft); setEditingId(null); setShowForm(false);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save wisdom."); }
    finally { setSaving(false); }
  };

  const edit = (item: WisdomItem) => {
    setDraft({
      kind: item.kind, content: item.content, sourceTitle: item.source_title || "",
      sourceAuthor: item.source_author || "", language: item.language,
      translation: item.translation || "", explanation: item.explanation || "",
      bookId: item.book_id
    });
    setEditingId(item.id); setShowForm(true);
  };

  const remove = (item: WisdomItem) => Alert.alert("Delete wisdom?", "This item will be permanently deleted.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: () => { void deleteWisdomItem(db, item.id).then(refresh).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to delete item.")); } }
  ]);

  const field = (label: string, key: DraftTextKey, placeholder: string, multiline = false) => (
    <View style={styles.field} key={key}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput value={String(draft[key] ?? "")} onChangeText={value => setDraft(current => ({ ...current, [key]: value }))} placeholder={placeholder} placeholderTextColor={colors.textMuted} style={[styles.input, multiline && styles.multiline]} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} />
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>MYLIFE · COLLECTION</Text>
        <Text style={styles.title}>Random Wisdom</Text>
        <Text style={styles.subtitle}>Keep the words and lessons worth returning to.</Text>
        <Pressable style={styles.primaryButton} onPress={() => { setDraft(emptyDraft); setEditingId(null); setShowForm(value => !value); }}>
          <Text style={styles.primaryButtonText}>{showForm && !editingId ? "Close form" : "Add wisdom  +"}</Text>
        </Pressable>

        {showForm ? <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>{editingId ? "Edit wisdom" : "New wisdom"}</Text>
          <View style={styles.chips}>{kinds.map(kind => <Pressable key={kind.value} onPress={() => setDraft(current => ({ ...current, kind: kind.value }))} style={[styles.chip, draft.kind === kind.value && styles.chipSelected]}><Text style={[styles.chipText, draft.kind === kind.value && styles.chipTextSelected]}>{kind.label}</Text></Pressable>)}</View>
          {field("CONTENT", "content", "Write or paste the quote / lesson", true)}
          {field("SOURCE", "sourceTitle", "Book, poem, person or source")}
          {field("AUTHOR", "sourceAuthor", "Author or speaker")}
          {field("LANGUAGE", "language", "e.g. ta, en")}
          {field("TRANSLATION", "translation", "Optional translation", true)}
          {field("EXPLANATION / CONTEXT", "explanation", "Why this matters to you", true)}
          {books.length > 0 ? <View style={styles.field}>
            <Text style={styles.fieldLabel}>LINK TO A BOOK (OPTIONAL)</Text>
            <View style={styles.chips}>
              <Pressable onPress={() => setDraft(current => ({ ...current, bookId: null }))} style={[styles.chip, !draft.bookId && styles.chipSelected]}><Text style={styles.chipText}>None</Text></Pressable>
              {books.map(book => <Pressable key={book.id} onPress={() => setDraft(current => ({ ...current, bookId: book.id }))} style={[styles.chip, draft.bookId === book.id && styles.chipSelected]}><Text style={styles.chipText}>{book.title}</Text></Pressable>)}
            </View>
          </View> : null}
          <Pressable disabled={saving} onPress={() => void save()} style={[styles.primaryButton, saving && styles.disabled]}><Text style={styles.primaryButtonText}>{saving ? "Saving…" : editingId ? "Save changes" : "Save to collection"}</Text></Pressable>
          <Pressable onPress={() => { setShowForm(false); setEditingId(null); setDraft(emptyDraft); }}><Text style={styles.cancel}>Cancel</Text></Pressable>
        </View> : null}

        <TextInput value={search} onChangeText={setSearch} placeholder="Search your collection…" placeholderTextColor={colors.textMuted} style={styles.search} />
        <View style={styles.filterRow}>
          <Pressable onPress={() => setFavoritesOnly(false)} style={[styles.filterChip, !favoritesOnly && styles.filterSelected]}><Text style={styles.filterText}>All wisdom</Text></Pressable>
          <Pressable onPress={() => setFavoritesOnly(true)} style={[styles.filterChip, favoritesOnly && styles.filterSelected]}><Text style={styles.filterText}>★ Favourites</Text></Pressable>
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator color={colors.violet} style={styles.loader} /> : null}
        {!loading && items.length === 0 ? <View style={styles.empty}><Text style={styles.sectionTitle}>Your collection starts here.</Text><Text style={styles.emptyCopy}>Save a Thirukkural, a line from a book, or a lesson you want to remember.</Text></View> : null}
        {items.map(item => <View key={item.id} style={styles.itemCard}>
          <View style={styles.itemHeader}>
            <Text style={styles.kind}>{item.kind === "thirukkural" ? "THIRUKKURAL" : item.kind === "lesson" ? "PERSONAL LESSON" : "QUOTE"}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={item.is_favorite ? "Remove from favourites" : "Add to favourites"} onPress={() => void setWisdomFavorite(db, item.id, item.is_favorite !== 1).then(refresh).catch(cause => setError(cause instanceof Error ? cause.message : "Unable to update favourite."))}><Text style={styles.star}>{item.is_favorite ? "★" : "☆"}</Text></Pressable>
          </View>
          <Text style={styles.quote}>{item.content}</Text>
          {item.translation ? <Text style={styles.translation}>{item.translation}</Text> : null}
          {item.explanation ? <Text style={styles.explanation}>{item.explanation}</Text> : null}
          {(item.source_title || item.source_author || item.book_title) ? <Text style={styles.source}>{[item.source_title, item.source_author, item.book_title ? `From: ${item.book_title}` : null].filter(Boolean).join(" · ")}</Text> : null}
          <View style={styles.actions}>
            <Pressable onPress={() => void Share.share({ message: [item.content, item.translation, item.source_title, item.source_author].filter(Boolean).join("\n\n") })}><Text style={styles.action}>Share</Text></Pressable>
            <Pressable onPress={() => edit(item)}><Text style={styles.action}>Edit</Text></Pressable>
            <Pressable onPress={() => remove(item)}><Text style={styles.delete}>Delete</Text></Pressable>
          </View>
        </View>)}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 18, paddingBottom: 36, gap: 14 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: colors.ink, fontSize: 32, fontWeight: "800", marginTop: 5, letterSpacing: -0.7 },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  primaryButton: { minHeight: 48, backgroundColor: colors.violet, borderRadius: radii.control, alignItems: "center", justifyContent: "center", paddingVertical: 13, paddingHorizontal: 16 },
  primaryButtonText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.5 },
  formCard: { backgroundColor: colors.surface, borderRadius: radii.card, padding: 17, gap: 12, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: { minHeight: 40, justifyContent: "center", backgroundColor: colors.surfaceMuted, paddingHorizontal: 13, paddingVertical: 9, borderRadius: radii.pill },
  chipSelected: { backgroundColor: colors.violetSoft },
  chipText: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  chipTextSelected: { color: colors.violet },
  field: { gap: 5 },
  fieldLabel: { color: colors.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 0.7 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 13, paddingVertical: 12, color: colors.ink, fontSize: 14, backgroundColor: colors.canvas },
  multiline: { minHeight: 75, textAlignVertical: "top" },
  cancel: { color: colors.textMuted, textAlign: "center", paddingVertical: 6, fontSize: 11, fontWeight: "700" },
  search: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 14, paddingVertical: 12, color: colors.ink, backgroundColor: colors.surface, fontSize: 14 },
  filterRow: { flexDirection: "row", gap: 7 },
  filterChip: { minHeight: 40, justifyContent: "center", backgroundColor: colors.surfaceMuted, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radii.pill },
  filterSelected: { backgroundColor: colors.violetSoft },
  filterText: { color: colors.inkSoft, fontSize: 10, fontWeight: "700" },
  loader: { marginVertical: 12 },
  error: { color: colors.danger, fontSize: 11 },
  empty: { backgroundColor: colors.surface, borderRadius: 15, padding: 18, gap: 5 },
  emptyCopy: { color: colors.textMuted, fontSize: 11, lineHeight: 17 },
  itemCard: { backgroundColor: colors.surface, borderRadius: radii.card - 4, padding: 17, borderWidth: 1, borderColor: colors.border, gap: 11 },
  itemHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  kind: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  star: { color: colors.amber, fontSize: 22 },
  quote: { color: colors.ink, fontSize: 17, lineHeight: 26, fontWeight: "600" },
  translation: { color: colors.inkSoft, fontSize: 12, lineHeight: 18, fontStyle: "italic" },
  explanation: { color: colors.textMuted, fontSize: 11, lineHeight: 17 },
  source: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 18, paddingTop: 5, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  action: { color: colors.violet, fontSize: 11, fontWeight: "800" },
  delete: { color: colors.danger, fontSize: 11, fontWeight: "700" }
});
}

