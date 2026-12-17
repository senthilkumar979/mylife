import WidgetKit
import SwiftUI
internal import ExpoWidgets

struct TodayWidget: Widget {
  let name: String = "TodayWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: WidgetsTimelineProvider(name: name)) { entry in
      WidgetsEntryView(entry: entry)
        .widgetURL(URL(string: "mylife://today"))
    }
    .configurationDisplayName("MyLife Today")
    .description("A quick view of your routines, next reminder and capture inbox.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

struct RoutineWidget: Widget {
  let name: String = "RoutineWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: WidgetsTimelineProvider(name: name)) { entry in
      WidgetsEntryView(entry: entry)
        .widgetURL(URL(string: "mylife://routines"))
    }
    .configurationDisplayName("MyLife Routines")
    .description("Today's routine progress and active routines.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

struct CaptureWidget: Widget {
  let name: String = "CaptureWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: WidgetsTimelineProvider(name: name)) { entry in
      WidgetsEntryView(entry: entry)
        .widgetURL(URL(string: "mylife://capture"))
    }
    .configurationDisplayName("MyLife Capture")
    .description("Your quick capture inbox count and latest item.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
