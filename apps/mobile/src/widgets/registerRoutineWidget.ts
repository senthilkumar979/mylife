import { createWidget } from "expo-widgets";
import layoutRegistry from "expo-widgets/bundle/build/ExpoWidgetsLayoutRegistry.json";

type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
  routineItems: string;
};

type RoutineWidgetConfiguration = {
  routineId: string;
};

const routine = layoutRegistry.widgets.RoutineWidget;
const initialProps: RoutineWidgetProps = {
  completed: routine.initialProps?.completed ?? 0,
  total: routine.initialProps?.total ?? 0,
  highlights: routine.initialProps?.highlights ?? "No active routines yet",
  routineItems: routine.initialProps?.routineItems ?? "[]"
};

export const routineWidget = createWidget<RoutineWidgetProps, RoutineWidgetConfiguration>(
  "RoutineWidget",
  routine.layout as never,
  initialProps
);
