import { useEffect, useState } from "react";
import { AppState, Linking, SafeAreaView, StatusBar } from "react-native";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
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
import { BackupSnapshotPocScreen } from "./src/screens/BackupSnapshotPocScreen";
import { BackupScreen } from "./src/screens/BackupScreen";
import { DataPortabilityScreen } from "./src/screens/DataPortabilityScreen";
import { CryptoPocScreen } from "./src/screens/CryptoPocScreen";
import { ThemeProvider, useTheme } from "./src/design/theme";
import "./src/widgets/registerTodayWidget";
import "./src/widgets/registerRoutineWidget";
import "./src/widgets/registerCaptureWidget";
import { syncTodayWidget } from "./src/widgets/syncTodayWidget";
import { runDailyBackupIfDue } from "./src/backup/dailyBackupService";
import { registerDailyBackupTask } from "./src/backup/backgroundBackupTask";
import "./src/backup/backgroundBackupTask";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true
  })
});

const WIDGET_ROUTES: Record<string, AppTab> = {
  today: "home",
  routines: "routines",
  capture: "capture"
};

function MainApp() {
  const db = useSQLiteContext();
  const [tab, setTab] = useState<AppTab>("home");

  useEffect(() => {
    const sync = () => {
      void syncTodayWidget(db).catch(error => {
        console.warn("[MyLife] Unable to refresh widgets:", error);
      });
    };

    sync();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") sync();
    });
    return () => subscription.remove();
  }, [db]);

  useEffect(() => {
    void registerDailyBackupTask().catch(error => {
      console.warn("[MyLife] Unable to register iOS daily backup task:", error);
    });

    const attemptDailyBackup = () => {
      void runDailyBackupIfDue(db).catch(error => {
        console.warn("[MyLife] Automatic daily backup failed:", error);
      });
    };

    attemptDailyBackup();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") attemptDailyBackup();
    });
    return () => subscription.remove();
  }, [db]);

  useEffect(() => {
    const navigateFromUrl = (url: string) => {
      const prefix = "mylife://";
      if (!url.startsWith(prefix)) return;

      const route = url.slice(prefix.length).split(/[/?#]/, 1)[0].toLowerCase();
      const destination = WIDGET_ROUTES[route];
      if (destination) setTab(destination);
    };

    const subscription = Linking.addEventListener("url", ({ url }) => {
      navigateFromUrl(url);
    });

    void Linking.getInitialURL()
      .then(url => {
        if (url) navigateFromUrl(url);
      })
      .catch(error => {
        console.warn("[MyLife] Unable to resolve launch URL:", error);
      });

    return () => subscription.remove();
  }, []);

  const { colors, scheme } = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <StatusBar barStyle={scheme === "dark" ? "light-content" : "dark-content"} />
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
      {tab === "backup" ? <BackupScreen onBack={() => setTab("more")} /> : null}
      {tab === "dataPortability" ? <DataPortabilityScreen onBack={() => setTab("more")} /> : null}
      {tab === "backupPoc" && __DEV__ ? <BackupSnapshotPocScreen onBack={() => setTab("more")} /> : null}
      {tab === "cryptoPoc" && __DEV__ ? <CryptoPocScreen onBack={() => setTab("more")} /> : null}
      {tab !== "home" ? <BottomTabBar selected={tab === "routines" || tab === "capture" ? tab : "more"} onSelect={setTab} /> : null}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SQLiteProvider databaseName="mylife.db" onInit={migrateDbIfNeeded}>
        <MainApp />
      </SQLiteProvider>
    </ThemeProvider>
  );
}
