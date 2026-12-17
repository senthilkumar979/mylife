import { createWidget } from "expo-widgets";
import { getWidgetLayout } from "./layoutRegistry";

type TodayWidgetProps = {
  routinesCompleted: number;
  routinesTotal: number;
  routineHighlights: string;
  captureInboxCount: number;
  nextReminder: string;
};

const entry = getWidgetLayout("TodayWidget");
const initialProps: TodayWidgetProps = {
  routinesCompleted: Number(entry.initialProps?.routinesCompleted ?? 0),
  routinesTotal: Number(entry.initialProps?.routinesTotal ?? 0),
  routineHighlights: String(entry.initialProps?.routineHighlights ?? "Open MyLife to refresh"),
  captureInboxCount: Number(entry.initialProps?.captureInboxCount ?? 0),
  nextReminder: String(entry.initialProps?.nextReminder ?? "Open MyLife to refresh")
};

export const todayWidget = createWidget<TodayWidgetProps>(
  "TodayWidget",
  entry.layout as never,
  initialProps
);
