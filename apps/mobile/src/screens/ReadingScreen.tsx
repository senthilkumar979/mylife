import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { SurfaceCard } from "../components/SurfaceCard";
import { colors, radii, spacing } from "../design/tokens";
import {
  addBookJournalEntry, createBook, listBooks, listBookJournalEntries, listReadingSessions, recordReadingSession,
  type Book, type BookJournalEntry, type BookJournalType, type ReadingSession
} from "../database/repository";

export function ReadingScreen() {
  const db = useSQLiteContext();
  const [books, setBooks] = useState<Book[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [journal, setJournal] = useState<BookJournalEntry[]>([]);
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [totalPages, setTotalPages] = useState("");
  const [page, setPage] = useState("");
  const [duration, setDuration] = useState("");
  const [journalContent, setJournalContent] = useState("");
  const [pageReference, setPageReference] = useState("");
  const [journalType, setJournalType] = useState<BookJournalType>("note");
  const [showAddBook, setShowAddBook] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (preferredBookId?: string) => {
    try {
      setError(null);
      const rows = await listBooks(db);
      setBooks(rows);
      const selected = rows.find(book => book.id === (preferredBookId ?? selectedBookId)) ?? rows[0] ?? null;
      if (selected) {
        setSelectedBookId(selected.id);
        setPage(String(selected.current_page));
        const [journalRows, sessionRows] = await Promise.all([
          listBookJournalEntries(db, selected.id), listReadingSessions(db, selected.id)
        ]);
        setJournal(journalRows);
        setSessions(sessionRows);
      } else {
        setSelectedBookId(null);
        setJournal([]);
        setSessions([]);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your library.");
    } finally {
      setLoading(false);
    }
  }, [db, selectedBookId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const selectedBook = books.find(book => book.id === selectedBookId) ?? null;

  const saveBook = async () => {
    if (!title.trim() || saving) return;
    try {
      setSaving(true);
      const book = await createBook(db, {
        title, author,
        totalPages: totalPages.trim() ? Number(totalPages) : null
      });
      setTitle(""); setAuthor(""); setTotalPages(""); setShowAddBook(false);
      setSelectedBookId(book.id);
      Keyboard.dismiss();
      await refresh(book.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add book.");
    } finally { setSaving(false); }
  };

  const saveProgress = async () => {
    if (!selectedBook || saving) return;
    try {
      setSaving(true);
      await recordReadingSession(db, selectedBook.id, {
        endPage: Number(page),
        durationMinutes: duration.trim() ? Number(duration) : null
      });
      setDuration("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save reading progress.");
    } finally { setSaving(false); }
  };

  const saveJournal = async () => {
    if (!selectedBook || !journalContent.trim() || saving) return;
    try {
      setSaving(true);
      await addBookJournalEntry(db, selectedBook.id, journalType, journalContent, pageReference);
      setJournalContent(""); setPageReference("");
      Keyboard.dismiss();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save journal entry.");
    } finally { setSaving(false); }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>MYLIFE · PERSONAL LIBRARY</Text>
      <Text style={styles.title}>Reading</Text>
      <Text style={styles.subtitle}>Keep your reading progress and thoughts together.</Text>

      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Your books · {books.length}</Text>
        <Pressable accessibilityRole="button" onPress={() => setShowAddBook(value => !value)} style={styles.addButton}>
          <Text style={styles.addButtonText}>{showAddBook ? "Close" : "+ Add book"}</Text>
        </Pressable>
      </View>

      {showAddBook ? (
        <SurfaceCard style={styles.formCard} accent={colors.violet}>
          <TextInput value={title} onChangeText={setTitle} placeholder="Book title" placeholderTextColor={colors.textMuted} style={styles.input} maxLength={200} />
          <TextInput value={author} onChangeText={setAuthor} placeholder="Author (optional)" placeholderTextColor={colors.textMuted} style={styles.input} maxLength={160} />
          <TextInput value={totalPages} onChangeText={setTotalPages} placeholder="Total pages (optional)" placeholderTextColor={colors.textMuted} keyboardType="number-pad" style={styles.input} />
          <Pressable disabled={!title.trim() || saving} onPress={() => void saveBook()} style={[styles.primaryButton, (!title.trim() || saving) && styles.disabled]}>
            <Text style={styles.primaryButtonText}>{saving ? "Saving…" : "Add to library"}</Text>
          </Pressable>
        </SurfaceCard>
      ) : null}

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={colors.violet} style={styles.loader} /> : null}
      {!loading && books.length === 0 ? (
        <SurfaceCard style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Your reading journey starts here.</Text>
          <Text style={styles.emptyCopy}>Add a book to track pages, sessions and the ideas worth remembering.</Text>
        </SurfaceCard>
      ) : null}

      <View style={styles.bookList}>
        {books.map(book => {
          const selected = selectedBookId === book.id;
          const percent = book.total_pages ? Math.min(100, Math.round(book.current_page / book.total_pages * 100)) : null;
          return (
            <Pressable key={book.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setSelectedBookId(book.id)} style={[styles.bookCard, selected && styles.bookCardSelected]}>
              <View style={styles.bookTop}>
                <View style={styles.bookInfo}>
                  <Text style={styles.bookTitle}>{book.title}</Text>
                  <Text style={styles.bookAuthor}>{book.author || "Author not added"}</Text>
                </View>
                <Text style={styles.status}>{book.status.replace("_", " ").toUpperCase()}</Text>
              </View>
              <View style={styles.progressRow}>
                <Text style={styles.progressText}>{book.current_page}{book.total_pages ? ` / ${book.total_pages} pages` : " pages"}</Text>
                {percent !== null ? <Text style={styles.progressText}>{percent}%</Text> : null}
              </View>
              <View style={styles.track}><View style={[styles.fill, { width: `${percent ?? 0}%` }]} /></View>
            </Pressable>
          );
        })}
      </View>

      {selectedBook ? (
        <>
          <Text style={styles.sectionTitle}>Update reading · {selectedBook.title}</Text>
          <SurfaceCard style={styles.formCard}>
            <Text style={styles.fieldLabel}>Current page</Text>
            <View style={styles.inlineFields}>
              <TextInput value={page} onChangeText={setPage} keyboardType="number-pad" style={[styles.input, styles.flexInput]} placeholder="Page number" />
              <TextInput value={duration} onChangeText={setDuration} keyboardType="number-pad" style={[styles.input, styles.durationInput]} placeholder="Minutes" />
            </View>
            <Pressable disabled={!page.trim() || saving} onPress={() => void saveProgress()} style={[styles.primaryButton, (!page.trim() || saving) && styles.disabled]}>
              <Text style={styles.primaryButtonText}>Save reading session</Text>
            </Pressable>
          </SurfaceCard>

          <Text style={styles.sectionTitle}>Book journal</Text>
          <SurfaceCard style={styles.formCard}>
            <View style={styles.typeRow}>
              {(["note", "quote", "lesson", "observation"] as const).map(type => (
                <Pressable key={type} onPress={() => setJournalType(type)} style={[styles.typeChip, journalType === type && styles.typeChipSelected]}>
                  <Text style={[styles.typeText, journalType === type && styles.typeTextSelected]}>{type}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput multiline value={journalContent} onChangeText={setJournalContent} placeholder="Capture an idea, quote or observation…" placeholderTextColor={colors.textMuted} style={[styles.input, styles.journalInput]} textAlignVertical="top" maxLength={10000} />
            <TextInput value={pageReference} onChangeText={setPageReference} placeholder="Page reference (optional)" placeholderTextColor={colors.textMuted} style={styles.input} />
            <Pressable disabled={!journalContent.trim() || saving} onPress={() => void saveJournal()} style={[styles.primaryButton, (!journalContent.trim() || saving) && styles.disabled]}>
              <Text style={styles.primaryButtonText}>Save journal entry</Text>
            </Pressable>
          </SurfaceCard>
          <Text style={styles.sectionTitle}>Reading sessions</Text>
          {sessions.length ? sessions.slice(0, 10).map(session => (
            <View key={session.id} style={styles.sessionRow}>
              <View style={styles.sessionCopy}>
                <Text style={styles.sessionDate}>{new Date(session.session_date + "T12:00:00").toLocaleDateString()}</Text>
                <Text style={styles.sessionPages}>{session.start_page} → {session.end_page} · {session.pages_read} pages</Text>
              </View>
              {session.duration_minutes != null ? <Text style={styles.sessionDuration}>{session.duration_minutes} min</Text> : null}
            </View>
          )) : <Text style={styles.emptySessions}>No reading sessions recorded yet.</Text>}
          <Text style={styles.sectionTitle}>Journal entries</Text>
          {journal.map(entry => (
            <View key={entry.id} style={styles.journalEntry}>
              <View style={styles.journalMeta}>
                <Text style={styles.journalType}>{entry.type.toUpperCase()}</Text>
                {entry.page_reference ? <Text style={styles.pageReference}>PAGE {entry.page_reference}</Text> : null}
              </View>
              <Text style={styles.journalText}>{entry.content}</Text>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 22, paddingBottom: 30 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: colors.ink, fontSize: 30, fontWeight: "800", marginTop: 7 },
  subtitle: { color: colors.textMuted, fontSize: 13, marginTop: 5, marginBottom: 20 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 20, marginBottom: 10 },
  addButton: { backgroundColor: colors.violetSoft, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 9 },
  addButtonText: { color: colors.violet, fontSize: 12, fontWeight: "800" },
  formCard: { padding: 14, marginBottom: 15, gap: 9 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: colors.ink, fontSize: 13, backgroundColor: colors.white },
  primaryButton: { backgroundColor: colors.violet, borderRadius: 11, alignItems: "center", paddingVertical: 12, marginTop: 3 },
  primaryButtonText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  bookList: { gap: 9 },
  bookCard: { backgroundColor: colors.white, borderRadius: 15, padding: 14, borderWidth: 1, borderColor: colors.border },
  bookCardSelected: { borderColor: colors.violet, borderWidth: 1.5 },
  bookTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  bookInfo: { flex: 1 },
  bookTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  bookAuthor: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
  status: { color: colors.violet, fontSize: 8, fontWeight: "800", letterSpacing: 0.5 },
  progressRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 13 },
  progressText: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  track: { height: 5, borderRadius: 5, backgroundColor: colors.surfaceMuted, overflow: "hidden", marginTop: 6 },
  fill: { height: 5, borderRadius: 5, backgroundColor: colors.emerald },
  emptyCard: { padding: 18 },
  emptyTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  emptyCopy: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  loader: { marginVertical: 16 },
  error: { color: colors.danger, fontSize: 11, marginBottom: 10 },
  fieldLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  inlineFields: { flexDirection: "row", gap: 8 },
  flexInput: { flex: 1 },
  durationInput: { width: 100 },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  typeChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
  typeChipSelected: { backgroundColor: colors.violetSoft },
  typeText: { color: colors.textMuted, fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
  typeTextSelected: { color: colors.violet },
  journalInput: { minHeight: 90, textAlignVertical: "top" },
  sessionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.white, borderRadius: 11, padding: 12, marginBottom: 7 },
  sessionCopy: { gap: 3 },
  sessionDate: { color: colors.ink, fontSize: 11, fontWeight: "700" },
  sessionPages: { color: colors.textMuted, fontSize: 10 },
  sessionDuration: { color: colors.violet, fontSize: 10, fontWeight: "800" },
  emptySessions: { color: colors.textMuted, fontSize: 11, marginBottom: 10 },
  journalEntry: { backgroundColor: colors.white, borderRadius: 13, padding: 13, marginBottom: 8 },
  journalMeta: { flexDirection: "row", justifyContent: "space-between" },
  journalType: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  pageReference: { color: colors.textMuted, fontSize: 9, fontWeight: "700" },
  journalText: { color: colors.inkSoft, fontSize: 12, lineHeight: 18, marginTop: 7 }
});
