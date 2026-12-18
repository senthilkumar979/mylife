import { View } from "react-native";
import { useTheme } from "../design/theme";
import { AppText } from "./AppText";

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
  const { colors } = useTheme();
  const completed = new Set(completionDates);
  const markByDate = Object.fromEntries(marks.map(entry => [entry.local_date, entry.mark]));
  const keys = dayKeys(adherence.windowDays);

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <AppText variant="caption" tone="muted" weight="700">
        Last {adherence.windowDays} days · {adherence.completedDays} complete · {adherence.restDays} rest · {adherence.skippedDays} skipped
      </AppText>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {keys.map(date => {
          const mark = markByDate[date];
          const backgroundColor = completed.has(date)
            ? colors.emerald
            : mark === "rest"
              ? colors.amber
              : mark === "skipped"
                ? colors.coral
                : colors.surfaceMuted;
          return (
            <View
              key={date}
              style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor }}
              accessibilityLabel={`${date} ${completed.has(date) ? "completed" : mark ?? "empty"}`}
            />
          );
        })}
      </View>
    </View>
  );
}
