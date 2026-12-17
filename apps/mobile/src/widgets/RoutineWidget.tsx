import { HStack, Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, padding } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import { PlatformColor } from "react-native";

type RoutineWidgetProps = {
  completed: number;
  total: number;
  highlights: string;
};

const RoutineWidgetView = (props: RoutineWidgetProps, environment: WidgetEnvironment) => {
  "widget";

  const progress = props.total > 0 ? Math.round((props.completed / props.total) * 100) : 0;
  const lines = props.highlights.split("\n").filter(Boolean);

  if (environment.widgetFamily === "systemSmall") {
    return (
      <VStack modifiers={[
        padding({ all: 14 }),
        containerBackground(PlatformColor("systemBackground"), "widget")
      ]}>
        <Text modifiers={[font({ weight: "bold", size: 15 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          ROUTINES
        </Text>
        <Text modifiers={[font({ weight: "bold", size: 29 })]}>
          {props.completed}/{props.total}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          goals complete · {progress}%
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
          ROUTINES
        </Text>
      </HStack>
      <HStack>
        <Text modifiers={[font({ weight: "bold", size: 25 })]}>{props.completed}/{props.total}</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          goals complete today
        </Text>
      </HStack>
      <VStack>
        {lines.length > 0 ? lines.map((line, index) => (
          <Text key={index} modifiers={[font({ size: 13 })]}>{line}</Text>
        )) : (
          <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            No active routines yet
          </Text>
        )}
      </VStack>
    </VStack>
  );
};

export default createWidget<RoutineWidgetProps>("RoutineWidget", RoutineWidgetView, {
  completed: 0,
  total: 0,
  highlights: "No active routines yet"
});
