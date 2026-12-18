import type { AppTab } from "../components/BottomTabBar";

/** WidgetKit deep-link paths (scheme `mylife://`). Keep in sync with App.tsx routing. */
export const WIDGET_DEEP_LINK_PATHS = {
  today: "today",
  routines: "routines",
  capture: "capture"
} as const;

export type WidgetDeepLinkPath = (typeof WIDGET_DEEP_LINK_PATHS)[keyof typeof WIDGET_DEEP_LINK_PATHS];

export const WIDGET_DEEP_LINKS = {
  today: `mylife://${WIDGET_DEEP_LINK_PATHS.today}`,
  routines: `mylife://${WIDGET_DEEP_LINK_PATHS.routines}`,
  capture: `mylife://${WIDGET_DEEP_LINK_PATHS.capture}`
} as const;

export const WIDGET_ROUTE_TABS: Record<WidgetDeepLinkPath, AppTab> = {
  today: "home",
  routines: "routines",
  capture: "capture"
};

export function widgetTabForUrl(url: string): AppTab | null {
  const prefix = "mylife://";
  if (!url.startsWith(prefix)) return null;
  const route = url.slice(prefix.length).split(/[/?#]/, 1)[0].toLowerCase();
  if (route === WIDGET_DEEP_LINK_PATHS.today) return WIDGET_ROUTE_TABS.today;
  if (route === WIDGET_DEEP_LINK_PATHS.routines) return WIDGET_ROUTE_TABS.routines;
  if (route === WIDGET_DEEP_LINK_PATHS.capture) return WIDGET_ROUTE_TABS.capture;
  return null;
}
