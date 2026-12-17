import { StyleSheet, Text, View } from "react-native";
import { colors } from "../design/tokens";

type Props = {
  completionDates: string[];
  adherence: { completedDays: number; restDays: number; skippedDays: number; windowDays: number };
  marks: { local_date: string; mark: "rest" | "skipped" }[];
};

function dayKeys(days: number): string[] {
  const keys: string[] = [];
  const cursor = new Date();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const value = new Date(cursor);
    value.setDate(cursor.getDate() - offset);
    keys.push(
      `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
    );
  }
  return keys;
}

export function RoutineHistoryStrip({ completionDates, adherence, marks }: Props) {
  const completed = new Set(completionDates);
  const markByDate = Object.fromEntries(marks.map(entry => [entry.local_date, entry.mark]));
  const keys = dayKeys(adherence.windowDays);

  return (
    <View style={styles.wrap}>
      <Text style={styles.caption}>
        Last {adherence.windowDays} days · {adherence.completedDays} complete · {adherence.restDays} rest · {adherence.skippedDays} skipped
      </Text>
      <View style={styles.row}>
        {keys.map(date => {
          const mark = markByDate[date];
          const tone = completed.has(date) ? styles.done : mark === "rest" ? styles.rest : mark === "skipped" ? styles.skipped : styles.empty;
          return <View key={date} style={[styles.cell, tone]} accessibilityLabel={`${date} ${completed.has(date) ? "completed" : mark ?? "empty"}`} />;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 8 },
  caption: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  row: { flexDirection: "row", gap: 4 },
  cell: { flex: 1, height: 10, borderRadius: 3 },
  done: { backgroundColor: colors.emerald },
  rest: { backgroundColor: colors.amber },
  skipped: { backgroundColor: colors.coral },
  empty: { backgroundColor: colors.surfaceMuted }
});
