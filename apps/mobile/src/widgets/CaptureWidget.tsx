import { Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, padding } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import { PlatformColor } from "react-native";

type CaptureWidgetProps = {
  inboxCount: number;
  latestCapture: string;
};

const CaptureWidgetView = (props: CaptureWidgetProps, environment: WidgetEnvironment) => {
  "widget";

  if (environment.widgetFamily === "systemSmall") {
    return (
      <VStack modifiers={[
        padding({ all: 14 }),
        containerBackground(PlatformColor("systemBackground"), "widget")
      ]}>
        <Text modifiers={[font({ weight: "bold", size: 15 })]}>MyLife</Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          CAPTURE INBOX
        </Text>
        <Text modifiers={[font({ weight: "bold", size: 31 })]}>{props.inboxCount}</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          {props.inboxCount === 1 ? "item to process" : "items to process"}
        </Text>
      </VStack>
    );
  }

  return (
    <VStack modifiers={[
      padding({ all: 16 }),
      containerBackground(PlatformColor("systemBackground"), "widget")
    ]}>
      <Text modifiers={[font({ weight: "bold", size: 17 })]}>MyLife</Text>
      <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
        QUICK CAPTURE · INBOX
      </Text>
      <Text modifiers={[font({ weight: "bold", size: 30 })]}>{props.inboxCount}</Text>
      <Text modifiers={[font({ size: 12 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
        {props.inboxCount === 1 ? "item waiting to be processed" : "items waiting to be processed"}
      </Text>
      <VStack>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(PlatformColor("secondaryLabel"))]}>
          MOST RECENT
        </Text>
        <Text modifiers={[font({ size: 14 })]}>
          {props.latestCapture || "Nothing in your inbox yet"}
        </Text>
      </VStack>
    </VStack>
  );
};

export default createWidget<CaptureWidgetProps>("CaptureWidget", CaptureWidgetView, {
  inboxCount: 0,
  latestCapture: "Nothing in your inbox yet"
});
