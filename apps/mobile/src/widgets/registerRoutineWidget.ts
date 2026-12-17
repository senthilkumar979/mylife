import { createWidget } from "expo-widgets";
import { getWidgetLayout } from "./layoutRegistry";

type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
  routineItems: string;
};

type RoutineWidgetConfiguration = {
  routineId: string;
};

const entry = getWidgetLayout("RoutineWidget");
const initial = entry.initialProps ?? {};
const initialProps: RoutineWidgetProps = {
  completed: typeof initial.completed === "number" ? initial.completed : 0,
  total: typeof initial.total === "number" ? initial.total : 0,
  highlights: typeof initial.highlights === "string" ? initial.highlights : "No active routines yet",
  routineItems: typeof initial.routineItems === "string" ? initial.routineItems : "[]"
};

export const routineWidget = createWidget<RoutineWidgetProps, RoutineWidgetConfiguration>(
  "RoutineWidget",
  entry.layout as never,
  initialProps
);
