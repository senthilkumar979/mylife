import { useState } from "react";
import { Pressable, SafeAreaView, StatusBar, StyleSheet, Text, View } from "react-native";
import { SQLiteProvider } from "expo-sqlite";
import { migrateDbIfNeeded } from "./src/database/migrations";
import { HomeScreen } from "./src/screens/HomeScreen";
import { RoutineScreen } from "./src/screens/RoutineScreen";

type Section = "capture" | "routines";

function MainApp() {
  const [section, setSection] = useState<Section>("routines");
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.tabs}>
        <Pressable onPress={() => setSection("routines")} style={[styles.tab, section === "routines" && styles.tabActive]}>
          <Text style={[styles.tabText, section === "routines" && styles.tabTextActive]}>Routines</Text>
        </Pressable>
        <Pressable onPress={() => setSection("capture")} style={[styles.tab, section === "capture" && styles.tabActive]}>
          <Text style={[styles.tabText, section === "capture" && styles.tabTextActive]}>Quick Capture</Text>
        </Pressable>
      </View>
      {section === "routines" ? <RoutineScreen /> : <HomeScreen />}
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
  safeArea: { flex: 1, backgroundColor: "#F7F7F5" },
  tabs: { flexDirection: "row", paddingHorizontal: 20, paddingTop: 8, gap: 8, backgroundColor: "#F7F7F5" },
  tab: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: "#ECEAE6" },
  tabActive: { backgroundColor: "#EAD2DD" },
  tabText: { color: "#716D67", fontSize: 12, fontWeight: "600" },
  tabTextActive: { color: "#873455", fontWeight: "800" }
});
