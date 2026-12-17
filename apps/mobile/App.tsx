import { StatusBar } from "react-native";
import { SQLiteProvider } from "expo-sqlite";
import { SafeAreaView, StyleSheet, Text, View } from "react-native";
import { migrateDbIfNeeded } from "./src/database/migrations";
import { HomeScreen } from "./src/screens/HomeScreen";

export default function App() {
  return (
    <SQLiteProvider databaseName="mylife.db" onInit={migrateDbIfNeeded}>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" />
        <HomeScreen />
      </SafeAreaView>
    </SQLiteProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F7F7F5"
  }
});