declare module "expo-widgets/bundle/build/ExpoWidgetsLayoutRegistry.json" {
  type TodayWidgetInitialProps = {
    routinesCompleted?: number;
    routinesTotal?: number;
    routineHighlights?: string;
    captureInboxCount?: number;
    nextReminder?: string;
  };

  const layoutRegistry: {
    widgets: {
      TodayWidget: {
        layout: string;
        initialProps?: TodayWidgetInitialProps;
      };
    };
  };

  export default layoutRegistry;
}
