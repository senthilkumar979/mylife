"use client";

import { useEffect } from "react";
import { applyTheme, type ThemePreference } from "@/lib/theme";
import { localDb } from "@/lib/local/db";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void localDb.preferences.get("theme").then(row => {
      applyTheme((row?.value as ThemePreference) || "system");
    }).catch(() => applyTheme("system"));
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      void localDb.preferences.get("theme").then(row => applyTheme((row?.value as ThemePreference) || "system"));
    };
    media.addEventListener("change", onChange);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(error => {
        console.error("MyLife service worker registration failed", error);
      });
    }
    return () => media.removeEventListener("change", onChange);
  }, []);
  return children;
}
