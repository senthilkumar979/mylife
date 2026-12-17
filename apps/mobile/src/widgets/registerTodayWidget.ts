import { createWidget } from "expo-widgets";
import layoutRegistry from "expo-widgets/bundle/build/ExpoWidgetsLayoutRegistry.json";

type TodayWidgetProps = {
  routinesCompleted: number;
  routinesTotal: number;
  captureInboxCount: number;
  nextReminder: string;
};

const today = layoutRegistry.widgets.TodayWidget;
const initialProps: TodayWidgetProps = {
  routinesCompleted: today.initialProps?.routinesCompleted ?? 0,
  routinesTotal: today.initialProps?.routinesTotal ?? 0,
  captureInboxCount: today.initialProps?.captureInboxCount ?? 0,
  nextReminder: today.initialProps?.nextReminder ?? "Open MyLife to refresh"
};

/**
 * Register from the prebuilt layout string (not the live `'widget'` function).
 * The native Widget constructor requires a String; passing the component function
 * crashes with "Conversion from JavaScript value of type 'function' to native 'String'".
 */
export const todayWidget = createWidget<TodayWidgetProps>(
  "TodayWidget",
  today.layout as never,
  initialProps
);
