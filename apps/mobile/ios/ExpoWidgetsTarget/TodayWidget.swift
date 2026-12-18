import WidgetKit
import SwiftUI
import AppIntents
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

// MARK: - Configurable Routine widget (App Intent)

struct RoutineWidgetConfigurationAppIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Routine Configuration"
  static var description: LocalizedStringResource = "Choose one routine to highlight, or show all routines."

  @Parameter(title: "Show", optionsProvider: RoutineWidgetRoutineIdOptionsProvider())
  var routineId: String?

  func perform() async throws -> some IntentResult {
    return .result()
  }
}

struct RoutineWidgetRoutineIdOptionsProvider: DynamicOptionsProvider {
  func results() async throws -> IntentItemCollection<String> {
    let options = widgetConfigurationOptions(
      name: "RoutineWidget",
      parameter: "routineId",
      fallback: [
        WidgetConfigurationOption(name: "All routines", value: "all")
      ]
    )

    return IntentItemCollection(sections: [
      IntentItemSection(items: options.map { option in
        IntentItem(
          option.value,
          title: LocalizedStringResource(stringLiteral: option.name),
          subtitle: option.subtitle.map { LocalizedStringResource(stringLiteral: $0) }
        )
      })
    ])
  }

  func defaultResult() async -> String? {
    return "all"
  }
}

struct RoutineWidgetTimelineEntry: TimelineEntry {
  let date: Date
  public let name: String
  public let props: [String: Any]?
  public let entryIndex: Int?
  let configuration: RoutineWidgetConfigurationAppIntent
}

struct RoutineWidgetTimelineProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> RoutineWidgetTimelineEntry {
    RoutineWidgetTimelineEntry(
      date: Date(),
      name: "RoutineWidget",
      props: WidgetsLayoutRegistry.initialProps(for: "RoutineWidget"),
      entryIndex: nil,
      configuration: RoutineWidgetConfigurationAppIntent()
    )
  }

  func snapshot(for configuration: RoutineWidgetConfigurationAppIntent, in context: Context) async -> RoutineWidgetTimelineEntry {
    let entries = parseTimeline(configuration: configuration)
    return entries.first ?? RoutineWidgetTimelineEntry(
      date: Date(),
      name: "RoutineWidget",
      props: WidgetsLayoutRegistry.initialProps(for: "RoutineWidget"),
      entryIndex: nil,
      configuration: configuration
    )
  }

  func timeline(for configuration: RoutineWidgetConfigurationAppIntent, in context: Context) async -> Timeline<RoutineWidgetTimelineEntry> {
    let entries = self.parseTimeline(configuration: configuration)
    return Timeline<RoutineWidgetTimelineEntry>(entries: entries, policy: .atEnd)
  }

  func parseTimeline(configuration: RoutineWidgetConfigurationAppIntent) -> [RoutineWidgetTimelineEntry] {
    guard let timeline = WidgetsStorage.getArray(forKey: "__expo_widgets_RoutineWidget_timeline") else {
      return [
        RoutineWidgetTimelineEntry(
          date: Date(),
          name: "RoutineWidget",
          props: WidgetsLayoutRegistry.initialProps(for: "RoutineWidget"),
          entryIndex: nil,
          configuration: configuration
        )
      ]
    }
    let entries: [RoutineWidgetTimelineEntry?] = timeline.enumerated().map { index, entry in
      guard let entry = entry as? [String: Any],
            let timestamp = entry["timestamp"] as? Int,
            let props = entry["props"] as? [String: Any] else {
        return nil
      }
      return RoutineWidgetTimelineEntry(
        date: Date(timeIntervalSince1970: Double(timestamp) / 1000),
        name: "RoutineWidget",
        props: props,
        entryIndex: index,
        configuration: configuration
      )
    }
    return entries.compactMap(\.self)
  }
}

struct RoutineWidgetEntryView: View {
  @Environment(\.self) var environment
  var entry: RoutineWidgetTimelineProvider.Entry

  init(entry: RoutineWidgetTimelineProvider.Entry) {
    self.entry = entry
  }

  private var widgetEnvironment: [String: Any] {
    var env: [String: Any] = getWidgetEnvironment(environment: environment)
    env["timestamp"] = Int(entry.date.timeIntervalSince1970 * 1000)
    env["configuration"] = [
      "routineId": entry.configuration.routineId ?? "all"
    ]
    return env
  }

  private var widgetEnvironmentString: String? {
    guard let data = try? JSONSerialization.data(withJSONObject: widgetEnvironment),
          let jsonString = String(data: data, encoding: .utf8) else {
      return nil
    }
    return jsonString
  }

  public var body: some View {
    if let layout = WidgetsLayoutRegistry.layout(for: entry.name) {
      let node = evaluateLayout(layout: layout, props: entry.props, environment: widgetEnvironment)
      WidgetsDynamicView(
        name: entry.name,
        kind: .widget,
        node: node,
        entryIndex: entry.entryIndex,
        environmentString: widgetEnvironmentString
      )
      .widgetURL(URL(string: "mylife://routines"))
    } else {
      EmptyWidgetView()
        .widgetURL(URL(string: "mylife://routines"))
    }
  }
}

@available(iOS 17.0, *)
struct RoutineWidget: Widget {
  let name: String = "RoutineWidget"

  var body: some WidgetConfiguration {
    AppIntentConfiguration(
      kind: name,
      intent: RoutineWidgetConfigurationAppIntent.self,
      provider: RoutineWidgetTimelineProvider()
    ) { entry in
      RoutineWidgetEntryView(entry: entry)
    }
    .configurationDisplayName("MyLife Routines")
    .description("Today's routine progress. Choose which routine this widget highlights.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}
