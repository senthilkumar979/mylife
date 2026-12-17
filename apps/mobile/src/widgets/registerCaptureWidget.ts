import { createWidget } from "expo-widgets";
import { getWidgetLayout } from "./layoutRegistry";

type CaptureWidgetProps = {
  inboxCount: number;
  latestCapture: string;
};

const entry = getWidgetLayout("CaptureWidget");
const initialProps: CaptureWidgetProps = {
  inboxCount: Number(entry.initialProps?.inboxCount ?? 0),
  latestCapture: String(entry.initialProps?.latestCapture ?? "Nothing in your inbox yet")
};

export const captureWidget = createWidget<CaptureWidgetProps>(
  "CaptureWidget",
  entry.layout as never,
  initialProps
);
