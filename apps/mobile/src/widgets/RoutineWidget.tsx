import { HStack, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  containerBackground,
  font,
  foregroundStyle,
  padding
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import { PlatformColor } from "react-native";
import { filterRoutineItemsForConfiguration, parseRoutineItems } from "./widgetSnapshot";

type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
  routineItems: string;
};

type RoutineWidgetConfiguration = {
  routineId?: string | null;
};

const RoutineWidgetView = (
  props: RoutineWidgetProps,
  environment: WidgetEnvironment<RoutineWidgetConfiguration>
) => {
  "widget";

  const progress = props.total > 0 ? Math.round((props.completed / props.total) * 100) : 0;
  const items = parseRoutineItems(props.routineItems);
  const routineId = environment.configuration?.routineId ?? "all";
  const family = environment.widgetFamily ?? "systemMedium";
  const { selectedRoutine, visibleItems } = filterRoutineItemsForConfiguration(
    items,
    routineId,
    family
  );
  const headlineCompleted = selectedRoutine
    ? Math.min(selectedRoutine.completed, selectedRoutine.target)
    : props.completed;
  const headlineTotal = selectedRoutine ? selectedRoutine.target : props.total;
  const a11y = selectedRoutine
    ? `MyLife routines, ${selectedRoutine.name} ${headlineCompleted} of ${headlineTotal}`
    : `MyLife routines, ${headlineCompleted} of ${headlineTotal} goals complete`;

  if (family === "systemSmall") {
    return (
      <VStack modifiers={[
        padding({ all: 14 }),
        containerBackground(PlatformColor("systemBackground"), "widget"),
        accessibilityLabel(a11y)
      ]}>
        <Text modifiers={[font({ weight: "bold", size: 15 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          ROUTINES
        </Text>
        <Text modifiers={[font({ weight: "bold", size: 29 })]}>
          {headlineCompleted}/{headlineTotal}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {selectedRoutine
            ? selectedRoutine.name
            : props.total === 0
              ? "No active routines yet"
              : `goals complete · ${progress}%`}
        </Text>
      </VStack>
    );
  }

  const isLarge = family === "systemLarge";

  return (
    <VStack modifiers={[
      padding({ all: isLarge ? 18 : 16 }),
      containerBackground(PlatformColor("systemBackground"), "widget"),
      accessibilityLabel(a11y)
    ]}>
      <HStack>
        <Text modifiers={[font({ weight: "bold", size: isLarge ? 18 : 17 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {selectedRoutine ? "ROUTINE" : "ROUTINES"}
        </Text>
      </HStack>
      <HStack>
        <Text modifiers={[font({ weight: "bold", size: isLarge ? 28 : 25 })]}>
          {headlineCompleted}/{headlineTotal}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {selectedRoutine
            ? selectedRoutine.name
            : props.total === 0
              ? "No active routines yet"
              : "goals complete today"}
        </Text>
      </HStack>
      <VStack>
        {visibleItems.length > 0 ? visibleItems.map(item => (
          <Text key={item.id} modifiers={[font({ size: isLarge ? 14 : 13 })]}>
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
    highlights: "Open MyLife to refresh",
    routineItems: "[]"
  }
);
