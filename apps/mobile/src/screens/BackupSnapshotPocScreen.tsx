import { useState, useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import * as SQLite from "expo-sqlite";
import type { SQLiteDatabase } from "expo-sqlite";
import { useTheme } from "../design/theme";
import type { ThemeColors } from "../design/tokens";
import { radii, spacing } from "../design/tokens";

type Props = { onBack: () => void };
type Check = { label: string; passed: boolean; detail: string };
type Report = { checks: Check[]; startedAt: string; finishedAt: string };

const SOURCE_NAME = "mylife-wal-poc-source.db";
const SNAPSHOT_NAME = "mylife-wal-poc-snapshot.db";
const SEED_BATCHES = 20;
const CONCURRENT_BATCHES = 80;

async function closeQuietly(database: SQLiteDatabase | null): Promise<void> {
  if (database) await database.closeAsync();
}

async function integrityCheck(database: SQLiteDatabase): Promise<string> {
  const result = await database.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
  return result?.integrity_check ?? "No integrity result";
}

async function runSnapshotPoc(): Promise<Report> {
  const startedAt = new Date().toISOString();
  let source: SQLiteDatabase | null = null;
  let destination: SQLiteDatabase | null = null;
  const checks: Check[] = [];
  try {
    source = await SQLite.openDatabaseAsync(SOURCE_NAME);
    await source.execAsync("PRAGMA journal_mode = WAL; DROP TABLE IF EXISTS poc_rows; CREATE TABLE poc_rows (id TEXT PRIMARY KEY NOT NULL, batch_id TEXT NOT NULL, row_kind TEXT NOT NULL);");
    const journal = await source.getFirstAsync<{ journal_mode: string }>("PRAGMA journal_mode");
    checks.push({ label: "Source uses WAL", passed: journal?.journal_mode.toLowerCase() === "wal", detail: journal?.journal_mode ?? "Unknown" });

    for (let index = 0; index < SEED_BATCHES; index += 1) {
      const batchId = `seed-${index}`;
      await source.withTransactionAsync(async () => {
        await source!.runAsync("INSERT INTO poc_rows (id, batch_id, row_kind) VALUES (?, ?, ?)", `${batchId}-a`, batchId, "a");
        await source!.runAsync("INSERT INTO poc_rows (id, batch_id, row_kind) VALUES (?, ?, ?)", `${batchId}-b`, batchId, "b");
      });
    }
    checks.push({ label: "Committed baseline written", passed: true, detail: `${SEED_BATCHES} complete transactions / ${SEED_BATCHES * 2} rows` });

    destination = await SQLite.openDatabaseAsync(SNAPSHOT_NAME);
    await destination.execAsync("DROP TABLE IF EXISTS poc_rows;");
    let signalFirstBatch: () => void = () => undefined;
    const firstBatchCommitted = new Promise<void>(resolve => {
      signalFirstBatch = resolve;
    });
    const writer = (async () => {
      for (let index = 0; index < CONCURRENT_BATCHES; index += 1) {
        const batchId = `live-${index}`;
        await source!.withTransactionAsync(async () => {
          await source!.runAsync("INSERT INTO poc_rows (id, batch_id, row_kind) VALUES (?, ?, ?)", `${batchId}-a`, batchId, "a");
          await source!.runAsync("INSERT INTO poc_rows (id, batch_id, row_kind) VALUES (?, ?, ?)", `${batchId}-b`, batchId, "b");
        });
        if (index === 0) {
          signalFirstBatch();
        }
        if (index % 4 === 0) await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
    })();
    await firstBatchCommitted;
    // Schema names are "main" on each open connection; file names are not ATTACH aliases.
    const backup = SQLite.backupDatabaseAsync({
      sourceDatabase: source,
      sourceDatabaseName: "main",
      destDatabase: destination,
      destDatabaseName: "main"
    });
    await Promise.all([writer, backup]);
    checks.push({ label: "Snapshot completed during concurrent writes", passed: true, detail: `${CONCURRENT_BATCHES} write transactions ran alongside backup` });

    await source.runAsync("INSERT INTO poc_rows (id, batch_id, row_kind) VALUES (?, ?, ?)", "after-backup-a", "after-backup", "a");
    await source.runAsync("INSERT INTO poc_rows (id, batch_id, row_kind) VALUES (?, ?, ?)", "after-backup-b", "after-backup", "b");
    await closeQuietly(destination);
    destination = null;
    await closeQuietly(source);
    source = null;

    destination = await SQLite.openDatabaseAsync(SNAPSHOT_NAME);
    source = await SQLite.openDatabaseAsync(SOURCE_NAME);
    const snapshotIntegrity = await integrityCheck(destination);
    checks.push({ label: "Snapshot integrity_check", passed: snapshotIntegrity === "ok", detail: snapshotIntegrity });

    const seedCount = await destination.getFirstAsync<{ count: number }>("SELECT COUNT(DISTINCT batch_id) AS count FROM poc_rows WHERE batch_id LIKE 'seed-%'");
    checks.push({ label: "All pre-snapshot committed rows exist", passed: seedCount?.count === SEED_BATCHES, detail: `${seedCount?.count ?? 0}/${SEED_BATCHES} baseline batches found` });

    const liveCount = await destination.getFirstAsync<{ count: number }>("SELECT COUNT(DISTINCT batch_id) AS count FROM poc_rows WHERE batch_id LIKE 'live-%'");
    checks.push({ label: "Concurrent writer reached snapshot", passed: (liveCount?.count ?? 0) >= 1, detail: `${liveCount?.count ?? 0} concurrent batches captured` });

    const partial = await destination.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM (SELECT batch_id FROM poc_rows GROUP BY batch_id HAVING COUNT(*) != 2)"
    );
    checks.push({ label: "No partial transaction batches", passed: partial?.count === 0, detail: `${partial?.count ?? 0} incomplete batches` });

    const sourceIntegrity = await integrityCheck(source);
    checks.push({ label: "Source integrity_check", passed: sourceIntegrity === "ok", detail: sourceIntegrity });
    await source.runAsync("INSERT INTO poc_rows (id, batch_id, row_kind) VALUES (?, ?, ?)", "source-still-writable", "post-reopen", "a");
    const writable = await source.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM poc_rows WHERE id = 'source-still-writable'");
    checks.push({ label: "Source remains writable after reopen", passed: writable?.count === 1, detail: writable?.count === 1 ? "Post-backup write committed" : "Post-backup write missing" });
  } catch (error) {
    checks.push({ label: "POC execution", passed: false, detail: error instanceof Error ? error.message : String(error) });
  } finally {
    await closeQuietly(destination);
    await closeQuietly(source);
  }
  return { checks, startedAt, finishedAt: new Date().toISOString() };
}

export function BackupSnapshotPocScreen({ onBack }: Props) {
  const { colors, radii, spacing } = useTheme();
  const styles = useMemo(() => createStyles(colors, radii, spacing), [colors, radii, spacing]);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const passed = report?.checks.filter(check => check.passed).length ?? 0;
  const total = report?.checks.length ?? 0;

  const run = async () => {
    if (running) return;
    setRunning(true);
    setReport(null);
    try {
      setReport(await runSnapshotPoc());
    } finally {
      setRunning(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={onBack} accessibilityRole="button" style={styles.back}><Text style={styles.backText}>‹  More</Text></Pressable>
        <Text style={styles.eyebrow}>DEVELOPER TOOL · GATE 1</Text>
        <Text style={styles.title}>SQLite snapshot test</Text>
        <Text style={styles.subtitle}>Exercises Expo SQLite's online backup API against isolated test databases. Your MyLife database is never opened or modified.</Text>
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Isolated test data only</Text>
          <Text style={styles.noticeText}>Each run recreates two dedicated POC databases. It does not read personal records, alter migrations or add backup functionality to the app.</Text>
        </View>
        <Pressable disabled={running} onPress={run} accessibilityRole="button" style={[styles.runButton, running && styles.disabled]}>
          {running ? <ActivityIndicator color={colors.white} /> : <Text style={styles.runText}>Run snapshot validation</Text>}
        </Pressable>
        {report ? (
          <View style={styles.report}>
            <View style={styles.reportHeader}>
              <Text style={styles.sectionTitle}>Test report</Text>
              <Text style={[styles.score, passed === total ? styles.good : styles.bad]}>{passed}/{total} passed</Text>
            </View>
            {report.checks.map((check, index) => (
              <View key={check.label} style={styles.check}>
                <Text style={[styles.checkMark, check.passed ? styles.good : styles.bad]}>{check.passed ? "✓" : "!"}</Text>
                <View style={styles.checkCopy}>
                  <Text style={styles.checkTitle}>{index + 1}. {check.label}</Text>
                  <Text style={styles.checkDetail}>{check.detail}</Text>
                </View>
              </View>
            ))}
            <Text style={styles.timestamp}>Started {report.startedAt}</Text>
            <Text style={styles.timestamp}>Finished {report.finishedAt}</Text>
            <Text style={styles.caveat}>This automated run does not prove background/foreground or interruption behaviour. Repeat on a physical iPhone and record those results separately.</Text>
          </View>
        ) : null}
        <Text style={styles.footer}>Test databases: {SOURCE_NAME} and {SNAPSHOT_NAME}</Text>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, radii: typeof import("../design/tokens").radii, spacing: typeof import("../design/tokens").spacing) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.page, paddingTop: 14, paddingBottom: 36, gap: 12 },
  back: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  backText: { color: colors.violet, fontSize: 15, fontWeight: "700" },
  eyebrow: { color: colors.violet, fontSize: 10, fontWeight: "800", letterSpacing: 1.4, marginTop: 4 },
  title: { color: colors.ink, fontSize: 27, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  notice: { backgroundColor: colors.amberSoft, borderRadius: radii.control, padding: 14, gap: 5 },
  noticeTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  noticeText: { color: colors.inkSoft, fontSize: 12, lineHeight: 18 },
  runButton: { backgroundColor: colors.violet, borderRadius: radii.control, minHeight: 50, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.6 },
  runText: { color: colors.white, fontSize: 14, fontWeight: "800" },
  report: { backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: 15, gap: 12 },
  reportHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  score: { fontSize: 13, fontWeight: "800" },
  check: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  checkMark: { fontSize: 17, fontWeight: "900", width: 20 },
  checkCopy: { flex: 1, gap: 3 },
  checkTitle: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  checkDetail: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  good: { color: colors.emerald },
  bad: { color: colors.danger },
  timestamp: { color: colors.textMuted, fontSize: 9 },
  caveat: { color: colors.inkSoft, fontSize: 11, lineHeight: 16, backgroundColor: colors.surfaceMuted, padding: 10, borderRadius: 10 },
  footer: { color: colors.textMuted, fontSize: 10, textAlign: "center", marginTop: 8 }
});
}

