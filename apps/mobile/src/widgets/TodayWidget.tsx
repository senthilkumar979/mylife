import { HStack, Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, padding } from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";
import { PlatformColor } from "react-native";
import type { SQLiteDatabase } from "expo-sqlite";
import {
  getRoutineDailyProgress,
  listQuickCaptures,
  listRoutines,
  listRoutineSchedules
} from "../database/repository";

type TodayWidgetProps = {
  routinesCompleted: number;
  routinesTotal: number;
  captureInboxCount: number;
  nextReminder: string;
};

function TodayWidgetView(props: TodayWidgetProps, environment: { widgetFamily: string }) {
  "widget";

  const progress = props.routinesTotal > 0
    ? Math.round((props.routinesCompleted / props.routinesTotal) * 100)
    : 0;

  if (environment.widgetFamily === "systemSmall") {
    return (
      <VStack modifiers={[
        padding({ all: 15 }),
        containerBackground(PlatformColor("secondarySystemGroupedBackground"), "widget")
      ]}>
        <HStack>
          <Text modifiers={[font({ weight: "bold", size: 16 })]}>MyLife</Text>
          <Text modifiers={[font({ size: 10, weight: "semibold" }), foregroundStyle(PlatformColor("systemIndigo"))]}>TODAY</Text>
        </HStack>
        <Text modifiers={[font({ size: 11, weight: "medium" }), foregroundStyle(PlatformColor("secondaryLabel"))]}>ROUTINE PROGRESS</Text>
        <HStack>
          <Text modifiers={[font({ weight: "bold", size: 30 })]}>{props.routinesCompleted}/{props.routinesTotal}</Text>
          <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(PlatformColor("systemIndigo"))]}>{progress}%</Text>
        </HStack>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>Capture inbox</Text>
        <Text modifiers={[font({ size: 20, weight: "bold" })]}>{props.captureInboxCount} <Text modifiers={[font({ size: 11, weight: "regular" }), foregroundStyle(PlatformColor("secondaryLabel"))]}>items</Text></Text>
      </VStack>
    );
  }

  return (
    <VStack modifiers={[
      padding({ all: 16 }),
      containerBackground(PlatformColor("secondarySystemGroupedBackground"), "widget")
    ]}>
      <HStack>
        <VStack>
          <Text modifiers={[font({ weight: "bold", size: 17 })]}>MyLife</Text>
          <Text modifiers={[font({ size: 10, weight: "semibold" }), foregroundStyle(PlatformColor("systemIndigo"))]}>YOUR DAY, IN FOCUS</Text>
        </VStack>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>TODAY</Text>
      </HStack>
      <HStack>
        <VStack>
          <Text modifiers={[font({ size: 10, weight: "semibold" }), foregroundStyle(PlatformColor("secondaryLabel"))]}>ROUTINES</Text>
          <Text modifiers={[font({ weight: "bold", size: 27 })]}>{props.routinesCompleted}/{props.routinesTotal}</Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>{progress}% complete</Text>
        </VStack>
        <VStack>
          <Text modifiers={[font({ size: 10, weight: "semibold" }), foregroundStyle(PlatformColor("secondaryLabel"))]}>CAPTURE INBOX</Text>
          <Text modifiers={[font({ weight: "bold", size: 27 })]}>{props.captureInboxCount}</Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>items to process</Text>
        </VStack>
      </HStack>
      <VStack>
        <Text modifiers={[font({ size: 10, weight: "semibold" }), foregroundStyle(PlatformColor("secondaryLabel"))]}>NEXT REMINDER</Text>
        <Text modifiers={[font({ weight: "medium", size: 13 })]}>{props.nextReminder}</Text>
      </VStack>
    </VStack>
  );
}

const todayWidget = createWidget<TodayWidgetProps>("TodayWidget", TodayWidgetView, {
  routinesCompleted: 0,
  routinesTotal: 0,
  captureInboxCount: 0,
  nextReminder: "No upcoming reminders"
});

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export async function refreshTodayWidget(db: SQLiteDatabase): Promise<void> {
  const now = new Date();
  const today = localDateKey(now);
  const routines = await listRoutines(db);
  const progress = await Promise.all(
    routines.map(routine => getRoutineDailyProgress(db, routine.id, today))
  );
  const captures = await listQuickCaptures(db, "inbox");

  const scheduleRows = await db.getAllAsync<{
    name: string;
    local_time: string;
    weekdays_mask: number;
  }>(
    `SELECT r.name, s.local_time, s.weekdays_mask
     FROM routine_schedules s
     INNER JOIN routines r ON r.id = s.routine_id
     WHERE r.is_active = 1
     ORDER BY s.local_time ASC`
  );

  const weekday = now.getDay();
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const next = scheduleRows.find(row =>
    (row.weekdays_mask & (1 << weekday)) !== 0 && row.local_time >= currentTime
  );
  const nextReminder = next
    ? `${next.name} · ${next.local_time}`
    : "No more reminders today";

  todayWidget.updateSnapshot({
    routinesCompleted: progress.filter(item => item.isComplete).length,
    routinesTotal: routines.length,
    captureInboxCount: captures.length,
    nextReminder
  });
}
