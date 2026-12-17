declare module "expo-widgets/bundle/build/ExpoWidgetsLayoutRegistry.json" {
  type TodayWidgetInitialProps = {
    routinesCompleted?: number;
    routinesTotal?: number;
    routineHighlights?: string;
    captureInboxCount?: number;
    nextReminder?: string;
  };

  type RoutineWidgetInitialProps = {
    completed?: number;
    total?: number;
    highlights?: string;
    routineItems?: string;
  };

  type CaptureWidgetInitialProps = {
    inboxCount?: number;
    latestCapture?: string;
  };

  const layoutRegistry: {
    widgets: {
      TodayWidget: {
        layout: string;
        initialProps?: TodayWidgetInitialProps;
      };
      RoutineWidget: {
        layout: string;
        initialProps?: RoutineWidgetInitialProps;
      };
      CaptureWidget: {
        layout: string;
        initialProps?: CaptureWidgetInitialProps;
      };
    };
  };

  export default layoutRegistry;
}
