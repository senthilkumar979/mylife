import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import {
  createQuickCapture,
  listQuickCaptures,
  type QuickCapture
} from "../database/repository";

export function HomeScreen() {
  const db = useSQLiteContext();
  const [captures, setCaptures] = useState<QuickCapture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setCaptures(await listQuickCaptures(db));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load local data.");
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addTestRecord = async () => {
    try {
      await createQuickCapture(db, `MyLife local database test — ${new Date().toLocaleString()}`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save test record.");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>MYLIFE · FOUNDATION</Text>
      <Text style={styles.title}>Your life, at a glance.</Text>
      <Text style={styles.subtitle}>
        Local-first personal data. Your iPhone is the source of truth.
      </Text>

      <View style={styles.statusCard}>
        <Text style={styles.cardTitle}>Local database</Text>
        <Text style={styles.status}>SQLite initialised</Text>
        <Text style={styles.helper}>
          This screen is a persistence test, not the final product UI.
        </Text>
        <Text accessibilityRole="button" onPress={addTestRecord} style={styles.action}>
          + Add test record
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Saved test records</Text>
      {loading ? (
        <ActivityIndicator />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <FlatList
          data={captures}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>No records yet. Add one to test persistence.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.capture}>
              <Text style={styles.captureText}>{item.content}</Text>
              <Text style={styles.captureDate}>
                {new Date(item.captured_at).toLocaleString()}
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, paddingTop: 32 },
  eyebrow: { color: "#A04E73", fontSize: 11, fontWeight: "700", letterSpacing: 1.5 },
  title: { color: "#20201F", fontSize: 32, fontWeight: "700", marginTop: 12 },
  subtitle: { color: "#66645F", fontSize: 15, lineHeight: 22, marginTop: 8 },
  statusCard: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 18, marginTop: 28 },
  cardTitle: { color: "#292825", fontSize: 16, fontWeight: "700" },
  status: { color: "#287A55", fontSize: 14, fontWeight: "600", marginTop: 12 },
  helper: { color: "#77746E", fontSize: 12, marginTop: 6 },
  action: { color: "#A04E73", fontSize: 15, fontWeight: "700", marginTop: 18, paddingVertical: 6 },
  sectionTitle: { color: "#292825", fontSize: 18, fontWeight: "700", marginTop: 28, marginBottom: 12 },
  list: { gap: 10, paddingBottom: 24 },
  capture: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 14 },
  captureText: { color: "#292825", fontSize: 14 },
  captureDate: { color: "#88857F", fontSize: 11, marginTop: 8 },
  empty: { color: "#77746E", fontSize: 13 },
  error: { color: "#B42318", fontSize: 13 }
});