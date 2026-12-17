import { createWidget } from "expo-widgets";
import { getWidgetLayout } from "./layoutRegistry";

type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
};

const entry = getWidgetLayout("RoutineWidget");
const initialProps: RoutineWidgetProps = {
  completed: Number(entry.initialProps?.completed ?? 0),
  total: Number(entry.initialProps?.total ?? 0),
  highlights: String(entry.initialProps?.highlights ?? "No active routines yet")
};

export const routineWidget = createWidget<RoutineWidgetProps>(
  "RoutineWidget",
  entry.layout as never,
  initialProps
);
