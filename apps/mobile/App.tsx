import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { SafeAreaView, StatusBar, StyleSheet } from "react-native";
import { SQLiteProvider } from "expo-sqlite";
import * as Notifications from "expo-notifications";
import { migrateDbIfNeeded } from "./src/database/migrations";
import { BottomTabBar, type AppTab } from "./src/components/BottomTabBar";
import { DashboardScreen } from "./src/screens/DashboardScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { RoutineScreen } from "./src/screens/RoutineScreen";
import { ReadingScreen } from "./src/screens/ReadingScreen";
import { ExpenseScreen } from "./src/screens/ExpenseScreen";
import { QuickTasksScreen } from "./src/screens/QuickTasksScreen";
import { WisdomScreen } from "./src/screens/WisdomScreen";
import { YearInReviewScreen } from "./src/screens/YearInReviewScreen";
import { MilestonesScreen } from "./src/screens/MilestonesScreen";
import { MoreScreen } from "./src/screens/MoreScreen";
import { colors } from "./src/design/tokens";
import { useSQLiteContext } from "expo-sqlite";
import { refreshTodayWidget } from "./src/widgets/TodayWidget";
import "./src/widgets/TodayWidget";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true
  })
});

function MainApp() {
  const db = useSQLiteContext();
  const [tab, setTab] = useState<AppTab>("home");
  const syncWidget = useCallback(() => { void refreshTodayWidget(db); }, [db]);
  useEffect(() => {
    syncWidget();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") syncWidget();
    });
    return () => subscription.remove();
  }, [syncWidget, tab]);
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      {tab === "home" ? <DashboardScreen onNavigate={setTab} /> : null}
      {tab === "more" ? <MoreScreen onNavigate={setTab} /> : null}
      {tab === "routines" ? <RoutineScreen /> : null}
      {tab === "capture" ? <HomeScreen /> : null}
      {tab === "reading" ? <ReadingScreen /> : null}
      {tab === "expenses" ? <ExpenseScreen /> : null}
      {tab === "tasks" ? <QuickTasksScreen /> : null}
      {tab === "wisdom" ? <WisdomScreen /> : null}
      {tab === "yearReview" ? <YearInReviewScreen onBack={() => setTab("home")} /> : null}
      {tab === "milestones" ? <MilestonesScreen onBack={() => setTab("home")} /> : null}
      {tab !== "home" ? <BottomTabBar selected={tab === "routines" || tab === "capture" ? tab : "more"} onSelect={setTab} /> : null}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SQLiteProvider databaseName="mylife.db" onInit={migrateDbIfNeeded}>
      <MainApp />
    </SQLiteProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas }
});
