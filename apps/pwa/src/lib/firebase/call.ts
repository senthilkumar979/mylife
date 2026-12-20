import { httpsCallable } from "firebase/functions";
import { getFunctionsClient } from "@/lib/firebase/config";

export async function callCloud<T>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  const callable = httpsCallable<Record<string, unknown>, T>(getFunctionsClient(), name);
  return (await callable(data)).data;
}

export function deviceLabel(): string {
  if (typeof navigator === "undefined") return "Web browser";
  if (navigator.userAgent.includes("iPhone")) return "iPhone";
  if (navigator.userAgent.includes("Mac")) return "Mac browser";
  return "Web browser";
}
