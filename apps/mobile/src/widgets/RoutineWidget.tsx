import { HStack, Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, padding } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import { PlatformColor } from "react-native";

type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
  routineItems: string;
};

type RoutineWidgetConfiguration = {
  routineId: string;
};

const RoutineWidgetView = (
  props: RoutineWidgetProps,
  environment: WidgetEnvironment<RoutineWidgetConfiguration>
) => {
  "widget";

  const progress = props.total > 0 ? Math.round((props.completed / props.total) * 100) : 0;
  const items = JSON.parse(props.routineItems) as {
    id: string;
    name: string;
    completed: number;
    target: number;
  }[];
  const selectedRoutine = environment.configuration.routineId === "all"
    ? undefined
    : items.find(item => item.id === environment.configuration.routineId);
  const visibleItems = selectedRoutine ? [selectedRoutine] : items.slice(0, 6);
  const headlineCompleted = selectedRoutine
    ? Math.min(selectedRoutine.completed, selectedRoutine.target)
    : props.completed;
  const headlineTotal = selectedRoutine ? selectedRoutine.target : props.total;
  const headlineProgress = headlineTotal > 0
    ? Math.round((headlineCompleted / headlineTotal) * 100)
    : 0;

  if (environment.widgetFamily === "systemSmall") {
    return (
      <VStack modifiers={[
        padding({ all: 14 }),
        containerBackground(PlatformColor("systemBackground"), "widget")
      ]}>
        <Text modifiers={[font({ weight: "bold", size: 15 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {selectedRoutine ? selectedRoutine.name.toUpperCase() : "ROUTINES"}
        </Text>
        <Text modifiers={[font({ weight: "bold", size: 29 })]}>
          {headlineCompleted}/{headlineTotal}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {selectedRoutine ? "daily target" : `goals complete · ${progress}%`}
        </Text>
      </VStack>
    );
  }

  return (
    <VStack modifiers={[
      padding({ all: 16 }),
      containerBackground(PlatformColor("systemBackground"), "widget")
    ]}>
      <HStack>
        <Text modifiers={[font({ weight: "bold", size: 17 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {selectedRoutine ? "ROUTINE" : "ROUTINES"}
        </Text>
      </HStack>
      <HStack>
        <Text modifiers={[font({ weight: "bold", size: 25 })]}>{headlineCompleted}/{headlineTotal}</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {selectedRoutine ? selectedRoutine.name : "goals complete today"}
        </Text>
      </HStack>
      <VStack>
        {visibleItems.length > 0 ? visibleItems.map(item => (
          <Text key={item.id} modifiers={[font({ size: 13 })]}>
            {item.name} · {Math.min(item.completed, item.target)}/{item.target}
          </Text>
        )) : (
          <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            No active routines yet
          </Text>
        )}
      </VStack>
    </VStack>
  );
};

export default createWidget<RoutineWidgetProps, RoutineWidgetConfiguration>(
  "RoutineWidget",
  RoutineWidgetView,
  {
    completed: 0,
    total: 0,
    highlights: "No active routines yet",
    routineItems: "[]"
  }
);
