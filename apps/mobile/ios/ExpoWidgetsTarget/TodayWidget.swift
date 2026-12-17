import WidgetKit
import SwiftUI
internal import ExpoWidgets

struct TodayWidget: Widget {
  let name: String = "TodayWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: WidgetsTimelineProvider(name: name)) { entry in
      WidgetsEntryView(entry: entry)
    }
    .configurationDisplayName("MyLife Today")
    .description("A quick view of your routines, next reminder and capture inbox.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}