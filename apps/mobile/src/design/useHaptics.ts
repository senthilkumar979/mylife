import * as Haptics from "expo-haptics";
import { useTheme } from "./theme";

export function useHaptics() {
  const { reduceMotion } = useTheme();

  const selection = () => {
    if (reduceMotion) return;
    void Haptics.selectionAsync().catch(() => undefined);
  };

  const success = () => {
    if (reduceMotion) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  const warning = () => {
    if (reduceMotion) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
  };

  const light = () => {
    if (reduceMotion) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  return { selection, success, warning, light };
}
