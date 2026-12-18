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

type TodayWidgetProps = {
  routinesCompleted: number;
  routinesTotal: number;
  routineHighlights: string;
  captureInboxCount: number;
  nextReminder: string;
};

const TodayWidgetView = (props: TodayWidgetProps, environment: WidgetEnvironment) => {
  "widget";

  const progress = props.routinesTotal > 0
    ? Math.round((props.routinesCompleted / props.routinesTotal) * 100)
    : 0;
  const emptyRoutines = props.routinesTotal === 0;
  const a11y = `MyLife today, ${props.routinesCompleted} of ${props.routinesTotal} routines, inbox ${props.captureInboxCount}, ${props.nextReminder}`;

  if (environment.widgetFamily === "systemSmall") {
    return (
      <VStack modifiers={[
        padding({ all: 14 }),
        containerBackground(PlatformColor("systemBackground"), "widget"),
        accessibilityLabel(a11y)
      ]}>
        <Text modifiers={[font({ weight: "bold", size: 15 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          TODAY
        </Text>
        <Text modifiers={[font({ weight: "bold", size: 27 })]}>
          {props.routinesCompleted}/{props.routinesTotal}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {emptyRoutines ? "No active routines yet" : `routines · ${progress}%`}
        </Text>
        <Text modifiers={[font({ size: 12 })]}>
          {props.captureInboxCount === 0 ? "Inbox clear" : `Inbox: ${props.captureInboxCount}`}
        </Text>
      </VStack>
    );
  }

  if (environment.widgetFamily === "systemLarge") {
    return (
      <VStack modifiers={[
        padding({ all: 20 }),
        containerBackground(PlatformColor("systemBackground"), "widget"),
        accessibilityLabel(a11y)
      ]}>
        <HStack>
          <Text modifiers={[font({ weight: "bold", size: 20 })]}>MyLife</Text>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            TODAY
          </Text>
        </HStack>
        <HStack>
          <VStack>
            <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
              ROUTINES COMPLETE
            </Text>
            <Text modifiers={[font({ weight: "bold", size: 29 })]}>
              {props.routinesCompleted}/{props.routinesTotal}
            </Text>
          </VStack>
          <VStack>
            <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
              CAPTURE INBOX
            </Text>
            <Text modifiers={[font({ weight: "bold", size: 29 })]}>
              {props.captureInboxCount}
            </Text>
          </VStack>
        </HStack>
        <VStack>
          <Text modifiers={[font({ weight: "bold", size: 12 })]}>YOUR ROUTINES</Text>
          <Text modifiers={[font({ size: 14 })]}>
            {emptyRoutines ? "No active routines yet" : props.routineHighlights}
          </Text>
        </VStack>
        <VStack>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            NEXT REMINDER
          </Text>
          <Text modifiers={[font({ weight: "medium", size: 14 })]}>{props.nextReminder}</Text>
        </VStack>
      </VStack>
    );
  }

  return (
    <VStack modifiers={[
      padding({ all: 16 }),
      containerBackground(PlatformColor("systemBackground"), "widget"),
      accessibilityLabel(a11y)
    ]}>
      <HStack>
        <Text modifiers={[font({ weight: "bold", size: 17 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          TODAY
        </Text>
      </HStack>
      <HStack>
        <VStack>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            ROUTINES
          </Text>
          <Text modifiers={[font({ weight: "bold", size: 24 })]}>
            {props.routinesCompleted}/{props.routinesTotal}
          </Text>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            {emptyRoutines ? "No active routines yet" : `${progress}% complete`}
          </Text>
        </VStack>
        <VStack>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            CAPTURE INBOX
          </Text>
          <Text modifiers={[font({ weight: "bold", size: 24 })]}>
            {props.captureInboxCount}
          </Text>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
            {props.captureInboxCount === 0 ? "Inbox clear" : "items to process"}
          </Text>
        </VStack>
      </HStack>
      <VStack>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          NEXT REMINDER
        </Text>
        <Text modifiers={[font({ weight: "medium", size: 14 })]}>{props.nextReminder}</Text>
      </VStack>
    </VStack>
  );
};

export default createWidget<TodayWidgetProps>("TodayWidget", TodayWidgetView, {
  routinesCompleted: 0,
  routinesTotal: 0,
  routineHighlights: "Open MyLife to refresh",
  captureInboxCount: 0,
  nextReminder: "Open MyLife to refresh"
});
