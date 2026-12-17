import { createWidget } from "expo-widgets";
import layoutRegistry from "expo-widgets/bundle/build/ExpoWidgetsLayoutRegistry.json";

type CaptureWidgetProps = {
  inboxCount: number;
  latestCapture: string;
};

const capture = layoutRegistry.widgets.CaptureWidget;
const initialProps: CaptureWidgetProps = {
  inboxCount: capture.initialProps?.inboxCount ?? 0,
  latestCapture: capture.initialProps?.latestCapture ?? "Nothing in your inbox yet"
};

export const captureWidget = createWidget<CaptureWidgetProps>(
  "CaptureWidget",
  capture.layout as never,
  initialProps
);
