import { createWidget } from "expo-widgets";
import layoutRegistry from "expo-widgets/bundle/build/ExpoWidgetsLayoutRegistry.json";

type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
};

const routine = layoutRegistry.widgets.RoutineWidget;
const initialProps: RoutineWidgetProps = {
  completed: routine.initialProps?.completed ?? 0,
  total: routine.initialProps?.total ?? 0,
  highlights: routine.initialProps?.highlights ?? "No active routines yet"
};

export const routineWidget = createWidget<RoutineWidgetProps>(
  "RoutineWidget",
  routine.layout as never,
  initialProps
);
