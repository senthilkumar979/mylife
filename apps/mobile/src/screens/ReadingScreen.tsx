import { useCallback, useEffect, useState, useMemo } from "react";
import { ActivityIndicator, Alert, Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import * as ImagePicker from "expo-image-picker";
import { deleteBookCover, getBookCoverUri, saveBookCover } from "../attachments/bookCovers";
import { SurfaceCard } from "../components/SurfaceCard";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";
import {
  addBookJournalEntry, createBook, deleteBook, deleteBookJournalEntry, getReadingGoalProgress, getReadingInsights, listBooks, listBookJournalEntries, listReadingSessions, recordReadingSession, deleteReadingSession, setBookCoverPath, setReadingWeeklyTarget, updateBook, updateBookJournalEntry, updateReadingSession,
  type Book, type BookJournalEntry, type BookJournalType, type BookStatus, type ReadingGoalProgress, type ReadingInsights, type ReadingSession
} from "../database/repository";

export function ReadingScreen() {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const db = useSQLiteContext();
  const [books, setBooks] = useState<Book[]>([]);
  const [insights, setInsights] = useState<ReadingInsights | null>(null);
  const [goal, setGoal] = useState<ReadingGoalProgress | null>(null);
  const [goalInput, setGoalInput] = useState("100");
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
  const [editingJournalId, setEditingJournalId] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionEditDate, setSessionEditDate] = useState("");
  const [sessionEditEndPage, setSessionEditEndPage] = useState("");
  const [sessionEditDuration, setSessionEditDuration] = useState("");
  const [sessionEditNote, setSessionEditNote] = useState("");
  const [showAddBook, setShowAddBook] = useState(false);
  const [editingBook, setEditingBook] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<BookStatus | "all">("all");
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editTotalPages, setEditTotalPages] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editLanguage, setEditLanguage] = useState("");
  const [editIsbn, setEditIsbn] = useState("");
  const [editRating, setEditRating] = useState<number | null>(null);
  const [editStatus, setEditStatus] = useState<BookStatus>("to_read");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (preferredBookId?: string) => {
    try {
      setError(null);
      const [rows, readingInsights, goalProgress] = await Promise.all([listBooks(db), getReadingInsights(db), getReadingGoalProgress(db)]);
      setBooks(rows);
      setInsights(readingInsights);
      setGoal(goalProgress);
      setGoalInput(String(goalProgress.weeklyTargetPages));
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
  const visibleBooks = books.filter(book => {
    const searchText = (book.title + " " + (book.author ?? "") + " " + (book.isbn ?? "")).toLocaleLowerCase();
    return searchText.includes(search.trim().toLocaleLowerCase()) &&
      (statusFilter === "all" || book.status === statusFilter);
  });

  const saveWeeklyGoal = async () => {
    const target = Number(goalInput);
    try {
      await setReadingWeeklyTarget(db, target);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save reading goal.");
    }
  };

  const beginEditBook = () => {
    if (!selectedBook) return;
    setEditTitle(selectedBook.title);
    setEditAuthor(selectedBook.author ?? "");
    setEditTotalPages(selectedBook.total_pages?.toString() ?? "");
    setEditGenre(selectedBook.genre ?? "");
    setEditLanguage(selectedBook.language ?? "");
    setEditIsbn(selectedBook.isbn ?? "");
    setEditRating(selectedBook.rating);
    setEditStatus(selectedBook.status);
    setEditingBook(true);
  };

  const pickBookCover = async () => {
    if (!selectedBook || saving) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.85
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.type && asset.type !== "image") throw new Error("Choose an image file.");
      setSaving(true);
      const nextPath = await saveBookCover(selectedBook.id, asset.uri, asset.mimeType, asset.fileSize);
      try {
        await setBookCoverPath(db, selectedBook.id, nextPath);
      } catch (error) {
        await deleteBookCover(nextPath).catch(() => undefined);
        throw error;
      }
      await deleteBookCover(selectedBook.cover_path).catch(() => undefined);
      await refresh(selectedBook.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save book cover.");
    } finally {
      setSaving(false);
    }
  };

  const confirmRemoveBookCover = () => {
    if (!selectedBook?.cover_path) return;
    Alert.alert("Remove book cover?", "The saved cover image will be deleted from this device.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => {
        void (async () => {
          try {
            await setBookCoverPath(db, selectedBook.id, null);
            await deleteBookCover(selectedBook.cover_path).catch(() => undefined);
            await refresh(selectedBook.id);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to remove book cover.");
          }
        })();
      }}
    ]);
  };

  const saveBookDetails = async () => {
    if (!selectedBook || saving) return;
    try {
      setSaving(true);
      await updateBook(db, selectedBook.id, {
        title: editTitle, author: editAuthor,
        totalPages: editTotalPages.trim() ? Number(editTotalPages) : null,
        genre: editGenre, language: editLanguage, isbn: editIsbn,
        rating: editRating, status: editStatus
      });
      setEditingBook(false);
      await refresh(selectedBook.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update book.");
    } finally { setSaving(false); }
  };

  const confirmDeleteBook = () => {
    if (!selectedBook) return;
    Alert.alert("Delete this book?", "This permanently deletes its reading sessions and journal entries too.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete book", style: "destructive", onPress: () => {
        void (async () => {
          try {
            await deleteBook(db, selectedBook.id);
            await deleteBookCover(selectedBook.cover_path).catch(() => undefined);
            setEditingBook(false);
            setSelectedBookId(null);
            await refresh();
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to delete book.");
          }
        })();
      }}
    ]);
  };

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

  const beginEditSession = (session: ReadingSession) => {
    setEditingSessionId(session.id);
    setSessionEditDate(session.session_date);
    setSessionEditEndPage(String(session.end_page ?? session.start_page ?? 0));
    setSessionEditDuration(session.duration_minutes?.toString() ?? "");
    setSessionEditNote(session.note ?? "");
  };

  const cancelEditSession = () => {
    setEditingSessionId(null);
    setSessionEditDate("");
    setSessionEditEndPage("");
    setSessionEditDuration("");
    setSessionEditNote("");
  };

  const saveSessionEdit = async () => {
    if (!editingSessionId || saving) return;
    try {
      setSaving(true);
      await updateReadingSession(db, editingSessionId, {
        endPage: Number(sessionEditEndPage),
        sessionDate: sessionEditDate.trim(),
        durationMinutes: sessionEditDuration.trim() ? Number(sessionEditDuration) : null,
        note: sessionEditNote
      });
      cancelEditSession();
      await refresh(selectedBook?.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update reading session.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteSession = (session: ReadingSession) => {
    Alert.alert(
      "Delete reading session?",
      "This removes the session. Later page totals and the book's current progress will be recalculated from the remaining history.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => {
          void (async () => {
            try {
              await deleteReadingSession(db, session.id);
              if (editingSessionId === session.id) cancelEditSession();
              await refresh(selectedBook?.id);
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Unable to delete reading session.");
            }
          })();
        }}
      ]
    );
  };

  const beginEditJournal = (entry: BookJournalEntry) => {
    setEditingJournalId(entry.id); setJournalType(entry.type);
    setJournalContent(entry.content); setPageReference(entry.page_reference ?? "");
  };
  const cancelEditJournal = () => {
    setEditingJournalId(null); setJournalType("note"); setJournalContent(""); setPageReference("");
  };
  const confirmDeleteJournal = (entry: BookJournalEntry) => {
    Alert.alert("Delete journal entry?", "This permanently deletes this entry.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => {
        void (async () => {
          try {
            await deleteBookJournalEntry(db, entry.id);
            if (editingJournalId === entry.id) cancelEditJournal();
            await refresh(selectedBook?.id);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to delete journal entry.");
          }
        })();
      }}
    ]);
  };

  const saveJournal = async () => {
    if (!selectedBook || !journalContent.trim() || saving) return;
    try {
      setSaving(true);
      if (editingJournalId) await updateBookJournalEntry(db, editingJournalId, journalType, journalContent, pageReference);
      else await addBookJournalEntry(db, selectedBook.id, journalType, journalContent, pageReference);
      setEditingJournalId(null); setJournalContent(""); setPageReference("");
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

      {insights ? (
        <>
          <Text style={styles.insightHeading}>Your reading at a glance</Text>
          <View style={styles.insightGrid}>
            <SurfaceCard style={styles.insightCard}>
              <Text style={styles.insightValue}>{insights.completedBooks}</Text>
              <Text style={styles.insightLabel}>Books completed</Text>
            </SurfaceCard>
            <SurfaceCard style={styles.insightCard}>
              <Text style={styles.insightValue}>{insights.currentlyReading}</Text>
              <Text style={styles.insightLabel}>Currently reading</Text>
            </SurfaceCard>
            <SurfaceCard style={styles.insightCard}>
              <Text style={styles.insightValue}>{insights.pagesThisMonth.toLocaleString()}</Text>
              <Text style={styles.insightLabel}>Pages this month</Text>
            </SurfaceCard>
            <SurfaceCard style={styles.insightCard}>
              <Text style={styles.insightValue}>{Math.round(insights.minutesThisMonth / 60 * 10) / 10}h</Text>
              <Text style={styles.insightLabel}>Reading time this month</Text>
            </SurfaceCard>
          </View>
          {goal ? (
            <SurfaceCard style={styles.goalCard} accent={colors.emerald}>
              <View style={styles.yearHeader}>
                <Text style={styles.yearTitle}>Weekly reading goal</Text>
                <Text style={styles.yearMeta}>{goal.pagesThisWeek.toLocaleString()} of {goal.weeklyTargetPages.toLocaleString()} pages</Text>
              </View>
              <View style={styles.goalTrack}>
                <View style={[styles.goalFill, { width: Math.min(100, goal.pagesThisWeek / goal.weeklyTargetPages * 100) + "%" }]} />
              </View>
              <View style={styles.goalEditRow}>
                <TextInput value={goalInput} onChangeText={setGoalInput} keyboardType="number-pad" accessibilityLabel="Weekly page target" style={[styles.input, styles.goalInput]} />
                <Text style={styles.goalUnit}>pages / week</Text>
                <Pressable onPress={() => void saveWeeklyGoal()} style={styles.goalSave}><Text style={styles.goalSaveText}>Save</Text></Pressable>
              </View>
            </SurfaceCard>
          ) : null}
          <SurfaceCard style={styles.yearCard}>
            <View style={styles.yearHeader}>
              <Text style={styles.yearTitle}>This year</Text>
              <Text style={styles.yearMeta}>{insights.pagesThisYear.toLocaleString()} pages · {Math.round(insights.minutesThisYear / 60 * 10) / 10} hours</Text>
            </View>
            <Text style={styles.chartTitle}>Pages read · last 6 months</Text>
            {insights.months.length ? insights.months.map(item => {
              const maxPages = Math.max(1, ...insights.months.map(month => month.pagesRead));
              const [year, month] = item.month.split("-").map(Number);
              const label = new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "short" });
              return (
                <View key={item.month} style={styles.monthRow}>
                  <Text style={styles.monthLabel}>{label}</Text>
                  <View style={styles.monthTrack}><View style={[styles.monthFill, { width: (item.pagesRead / maxPages * 100) + "%" }]} /></View>
                  <Text style={styles.monthValue}>{item.pagesRead}</Text>
                </View>
              );
            }) : <Text style={styles.emptySessions}>Log your first reading session to see monthly activity.</Text>}
          </SurfaceCard>
        </>
      ) : null}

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

      <TextInput value={search} onChangeText={setSearch} placeholder="Search title, author or ISBN" placeholderTextColor={colors.textMuted} style={styles.input} accessibilityLabel="Search books" />
      <View style={styles.filterRow}>
        {(["all", "to_read", "reading", "completed", "paused"] as const).map(filter => (
          <Pressable key={filter} onPress={() => setStatusFilter(filter)} style={[styles.filterChip, statusFilter === filter && styles.filterChipSelected]}>
            <Text style={[styles.filterText, statusFilter === filter && styles.filterTextSelected]}>{filter === "all" ? "All" : filter.replace("_", " ")}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.bookList}>
        {visibleBooks.map(book => {
          const selected = selectedBookId === book.id;
          const percent = book.total_pages ? Math.min(100, Math.round(book.current_page / book.total_pages * 100)) : null;
          return (
            <Pressable key={book.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setSelectedBookId(book.id)} style={[styles.bookCard, selected && styles.bookCardSelected]}>
              <View style={styles.bookTop}>
                {book.cover_path && getBookCoverUri(book.cover_path) ? (
                  <Image source={{ uri: getBookCoverUri(book.cover_path)! }} style={styles.bookCoverThumb} resizeMode="cover" />
                ) : (
                  <View style={styles.bookCoverPlaceholder}><Text style={styles.bookCoverPlaceholderText}>BOOK</Text></View>
                )}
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
      {visibleBooks.length === 0 && books.length > 0 ? (
        <Text style={styles.emptySessions}>No books match your search or selected status.</Text>
      ) : null}

      {selectedBook ? (
        <>
          <View style={styles.detailHeader}>
            <Text style={styles.sectionTitle}>Book details</Text>
            <Pressable onPress={beginEditBook} accessibilityRole="button"><Text style={styles.actionText}>Edit details</Text></Pressable>
          </View>
          {editingBook ? (
            <SurfaceCard style={styles.formCard} accent={colors.violet}>
              <View style={styles.coverEditorRow}>
                {selectedBook.cover_path && getBookCoverUri(selectedBook.cover_path) ? (
                  <Image source={{ uri: getBookCoverUri(selectedBook.cover_path)! }} style={styles.coverEditorImage} resizeMode="cover" />
                ) : (
                  <View style={styles.coverEditorPlaceholder}><Text style={styles.bookCoverPlaceholderText}>NO COVER</Text></View>
                )}
                <View style={styles.coverEditorActions}>
                  <Text style={styles.fieldLabel}>BOOK COVER</Text>
                  <Pressable onPress={() => void pickBookCover()} disabled={saving} style={styles.coverAction}>
                    <Text style={styles.actionText}>{selectedBook.cover_path ? "Change cover" : "Choose cover"}</Text>
                  </Pressable>
                  {selectedBook.cover_path ? <Pressable onPress={confirmRemoveBookCover}><Text style={styles.deleteText}>Remove cover</Text></Pressable> : null}
                  <Text style={styles.coverHint}>JPEG, PNG, WebP or HEIC · max 12 MB</Text>
                </View>
              </View>
              <TextInput value={editTitle} onChangeText={setEditTitle} placeholder="Title" style={styles.input} />
              <TextInput value={editAuthor} onChangeText={setEditAuthor} placeholder="Author" style={styles.input} />
              <TextInput value={editTotalPages} onChangeText={setEditTotalPages} keyboardType="number-pad" placeholder="Total pages" style={styles.input} />
              <TextInput value={editGenre} onChangeText={setEditGenre} placeholder="Genre" style={styles.input} />
              <TextInput value={editLanguage} onChangeText={setEditLanguage} placeholder="Language" style={styles.input} />
              <TextInput value={editIsbn} onChangeText={setEditIsbn} placeholder="ISBN" style={styles.input} />
              <Text style={styles.fieldLabel}>Status</Text>
              <View style={styles.typeRow}>
                {(["to_read", "reading", "completed", "paused"] as const).map(status => (
                  <Pressable key={status} onPress={() => setEditStatus(status)} style={[styles.typeChip, editStatus === status && styles.typeChipSelected]}>
                    <Text style={[styles.typeText, editStatus === status && styles.typeTextSelected]}>{status.replace("_", " ")}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.fieldLabel}>Rating</Text>
              <View style={styles.typeRow}>
                {[1, 2, 3, 4, 5].map(value => (
                  <Pressable key={value} onPress={() => setEditRating(editRating === value ? null : value)} style={[styles.typeChip, editRating === value && styles.typeChipSelected]}>
                    <Text style={[styles.typeText, editRating === value && styles.typeTextSelected]}>{value} ★</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => setEditRating(null)} style={styles.typeChip}><Text style={styles.typeText}>Clear</Text></Pressable>
              </View>
              <Pressable disabled={!editTitle.trim() || saving} onPress={() => void saveBookDetails()} style={[styles.primaryButton, (!editTitle.trim() || saving) && styles.disabled]}>
                <Text style={styles.primaryButtonText}>Save book details</Text>
              </Pressable>
              <Pressable onPress={confirmDeleteBook} style={styles.deleteButton}><Text style={styles.deleteText}>Delete book and its history</Text></Pressable>
              <Pressable onPress={() => setEditingBook(false)}><Text style={styles.cancelText}>Cancel editing</Text></Pressable>
            </SurfaceCard>
          ) : null}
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
              {(["note", "quote", "character", "lesson", "observation", "summary"] as const).map(type => (
                <Pressable key={type} onPress={() => setJournalType(type)} style={[styles.typeChip, journalType === type && styles.typeChipSelected]}>
                  <Text style={[styles.typeText, journalType === type && styles.typeTextSelected]}>{type}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput multiline value={journalContent} onChangeText={setJournalContent} placeholder="Capture an idea, quote or observation…" placeholderTextColor={colors.textMuted} style={[styles.input, styles.journalInput]} textAlignVertical="top" maxLength={10000} />
            <TextInput value={pageReference} onChangeText={setPageReference} placeholder="Page reference (optional)" placeholderTextColor={colors.textMuted} style={styles.input} />
            <Pressable disabled={!journalContent.trim() || saving} onPress={() => void saveJournal()} style={[styles.primaryButton, (!journalContent.trim() || saving) && styles.disabled]}>
              <Text style={styles.primaryButtonText}>{editingJournalId ? "Update journal entry" : "Save journal entry"}</Text>
            </Pressable>
            {editingJournalId ? <Pressable onPress={cancelEditJournal}><Text style={styles.cancelText}>Cancel editing</Text></Pressable> : null}
          </SurfaceCard>
          <Text style={styles.sectionTitle}>Reading sessions</Text>
          {sessions.length ? sessions.slice(0, 10).map(session => (
            <View key={session.id} style={styles.sessionCard}>
              <View style={styles.sessionRow}>
                <View style={styles.sessionCopy}>
                  <Text style={styles.sessionDate}>{new Date(session.session_date + "T12:00:00").toLocaleDateString()}</Text>
                  <Text style={styles.sessionPages}>{session.start_page} → {session.end_page} · {session.pages_read} pages</Text>
                  {session.note ? <Text style={styles.sessionPages}>{session.note}</Text> : null}
                </View>
                {session.duration_minutes != null ? <Text style={styles.sessionDuration}>{session.duration_minutes} min</Text> : null}
              </View>
              <View style={styles.journalActions}>
                <Pressable onPress={() => beginEditSession(session)}><Text style={styles.actionText}>Edit</Text></Pressable>
                <Pressable onPress={() => confirmDeleteSession(session)}><Text style={styles.deleteText}>Delete</Text></Pressable>
              </View>
              {editingSessionId === session.id ? (
                <View style={styles.sessionEditForm}>
                  <Text style={styles.fieldLabel}>SESSION DATE · YYYY-MM-DD</Text>
                  <TextInput value={sessionEditDate} onChangeText={setSessionEditDate} placeholder="YYYY-MM-DD" autoCapitalize="none" style={styles.input} />
                  <Text style={styles.fieldLabel}>LAST PAGE READ</Text>
                  <TextInput value={sessionEditEndPage} onChangeText={setSessionEditEndPage} keyboardType="number-pad" style={styles.input} />
                  <Text style={styles.fieldLabel}>DURATION IN MINUTES (OPTIONAL)</Text>
                  <TextInput value={sessionEditDuration} onChangeText={setSessionEditDuration} keyboardType="number-pad" placeholder="Minutes" style={styles.input} />
                  <Text style={styles.fieldLabel}>NOTE (OPTIONAL)</Text>
                  <TextInput value={sessionEditNote} onChangeText={setSessionEditNote} multiline style={[styles.input, styles.journalInput]} />
                  <Pressable disabled={saving} onPress={() => void saveSessionEdit()} style={[styles.primaryButton, saving && styles.disabled]}>
                    <Text style={styles.primaryButtonText}>Save session changes</Text>
                  </Pressable>
                  <Pressable onPress={cancelEditSession}><Text style={styles.cancelText}>Cancel editing</Text></Pressable>
                </View>
              ) : null}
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
              <View style={styles.journalActions}>
                <Pressable onPress={() => beginEditJournal(entry)} accessibilityRole="button"><Text style={styles.actionText}>Edit</Text></Pressable>
                <Pressable onPress={() => confirmDeleteJournal(entry)} accessibilityRole="button"><Text style={styles.deleteText}>Delete</Text></Pressable>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 18, paddingBottom: 36 },
  eyebrow: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: colors.ink, fontSize: 32, fontWeight: "800", marginTop: 7, letterSpacing: -0.7 },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 5, marginBottom: 18 },
  insightHeading: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 5, marginBottom: 11 },
  insightGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 5 },
  insightCard: { width: "47%", flexGrow: 1, padding: 15, gap: 4 },
  insightValue: { color: colors.ink, fontSize: 25, fontWeight: "800", letterSpacing: -0.5 },
  insightLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "600" },
  goalCard: { padding: 16, marginTop: 11, gap: 11, marginBottom: 5 },
  goalTrack: { height: 9, borderRadius: 9, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  goalFill: { height: 9, borderRadius: 9, backgroundColor: colors.emerald },
  goalEditRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  goalInput: { width: 76, paddingVertical: 8 },
  goalUnit: { color: colors.textMuted, fontSize: 10, flex: 1 },
  goalSave: { backgroundColor: colors.emeraldSoft, borderRadius: radii.pill, paddingHorizontal: 13, paddingVertical: 9 },
  goalSaveText: { color: colors.emerald, fontSize: 11, fontWeight: "800" },
  yearCard: { padding: 16, marginTop: 11, gap: 13, marginBottom: 7 },
  yearHeader: { gap: 4 },
  yearTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  yearMeta: { color: colors.textMuted, fontSize: 11 },
  chartTitle: { color: colors.inkSoft, fontSize: 11, fontWeight: "700" },
  monthRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  monthLabel: { width: 31, color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  monthTrack: { flex: 1, height: 7, borderRadius: 8, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  monthFill: { height: 7, borderRadius: 8, backgroundColor: colors.violet },
  monthValue: { width: 36, textAlign: "right", color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: "800", marginTop: 22, marginBottom: 11 },
  addButton: { minHeight: 44, justifyContent: "center", backgroundColor: colors.violetSoft, borderRadius: radii.pill, paddingHorizontal: 15, paddingVertical: 9 },
  addButtonText: { color: colors.violet, fontSize: 12, fontWeight: "800" },
  formCard: { padding: 16, marginBottom: 16, gap: 11 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 13, paddingVertical: 12, color: colors.ink, fontSize: 14, backgroundColor: colors.canvas },
  primaryButton: { minHeight: 48, backgroundColor: colors.violet, borderRadius: radii.control, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 12, marginTop: 4 },
  primaryButtonText: { color: colors.white, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  bookList: { gap: 11 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 11, marginBottom: 9 },
  filterChip: { minHeight: 38, justifyContent: "center", paddingHorizontal: 12, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
  filterChipSelected: { backgroundColor: colors.violetSoft },
  filterText: { color: colors.textMuted, fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
  filterTextSelected: { color: colors.violet },
  detailHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  actionText: { color: colors.violet, fontSize: 11, fontWeight: "800" },
  deleteButton: { alignItems: "center", paddingVertical: 10, marginTop: 5 },
  deleteText: { color: colors.danger, fontSize: 11, fontWeight: "800" },
  cancelText: { color: colors.textMuted, fontSize: 11, fontWeight: "700", textAlign: "center", paddingVertical: 6 },
  bookCoverThumb: { width: 48, height: 70, borderRadius: 7, backgroundColor: colors.surfaceMuted },
  bookCoverPlaceholder: { width: 48, height: 70, borderRadius: 7, backgroundColor: colors.violetSoft, alignItems: "center", justifyContent: "center" },
  bookCoverPlaceholderText: { color: colors.violet, fontSize: 7, fontWeight: "800", letterSpacing: 0.5 },
  coverEditorRow: { flexDirection: "row", gap: 14, alignItems: "center", marginBottom: 8 },
  coverEditorImage: { width: 76, height: 112, borderRadius: 9, backgroundColor: colors.surfaceMuted },
  coverEditorPlaceholder: { width: 76, height: 112, borderRadius: 9, backgroundColor: colors.violetSoft, alignItems: "center", justifyContent: "center" },
  coverEditorActions: { flex: 1, gap: 8 },
  coverAction: { alignSelf: "flex-start", backgroundColor: colors.violetSoft, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radii.pill },
  coverHint: { color: colors.textMuted, fontSize: 9, lineHeight: 14 },
  bookCard: { backgroundColor: colors.surface, borderRadius: radii.card - 4, padding: 16, borderWidth: 1, borderColor: colors.border },
  bookCardSelected: { borderColor: colors.violet, borderWidth: 1.5 },
  bookTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  bookInfo: { flex: 1 },
  bookTitle: { color: colors.ink, fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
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
  sessionCard: { backgroundColor: colors.surface, borderRadius: radii.card - 5, padding: 14, marginBottom: 9, borderWidth: 1, borderColor: colors.border },
  sessionEditForm: { gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  sessionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sessionCopy: { gap: 3 },
  sessionDate: { color: colors.ink, fontSize: 11, fontWeight: "700" },
  sessionPages: { color: colors.textMuted, fontSize: 10 },
  sessionDuration: { color: colors.violet, fontSize: 10, fontWeight: "800" },
  emptySessions: { color: colors.textMuted, fontSize: 11, marginBottom: 10 },
  journalEntry: { backgroundColor: colors.surface, borderRadius: radii.card - 5, padding: 15, marginBottom: 9, borderWidth: 1, borderColor: colors.border },
  journalMeta: { flexDirection: "row", justifyContent: "space-between" },
  journalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 18, marginTop: 10 },
  journalType: { color: colors.violet, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  pageReference: { color: colors.textMuted, fontSize: 9, fontWeight: "700" },
  journalText: { color: colors.inkSoft, fontSize: 12, lineHeight: 18, marginTop: 7 }
});
}

