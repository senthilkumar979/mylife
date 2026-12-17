type WidgetRegistryEntry = {
  layout: string;
  initialProps?: Record<string, unknown>;
};

type LayoutRegistry = {
  widgets: Record<string, WidgetRegistryEntry>;
};

/**
 * Metro/Babel default-import interop can wrap JSON as `{ default: data }` or leave it
 * as the raw object. Normalize both shapes.
 */
function unwrapRegistry(value: unknown): LayoutRegistry {
  if (!value || typeof value !== "object") {
    throw new Error("ExpoWidgetsLayoutRegistry.json did not load");
  }

  const root = value as { default?: LayoutRegistry; widgets?: LayoutRegistry["widgets"] };
  const registry = root.widgets ? (root as LayoutRegistry) : root.default;
  if (!registry?.widgets) {
    throw new Error("ExpoWidgetsLayoutRegistry.json is missing widgets");
  }
  return registry;
}

// Use require so Babel does not rewrite property access onto `.default`.
const layoutRegistry = unwrapRegistry(
  require("expo-widgets/bundle/build/ExpoWidgetsLayoutRegistry.json")
);

export function getWidgetLayout(name: string): WidgetRegistryEntry {
  const entry = layoutRegistry.widgets[name];
  if (!entry || typeof entry.layout !== "string" || entry.layout.length === 0) {
    throw new Error(
      `Missing layout for ${name}. Rebuild native widgets (expo prebuild / run:ios) so ExpoWidgetsLayoutRegistry.json includes this widget.`
    );
  }
  return entry;
}
