"use client";

import { AppShell } from "@/components/shell/AppShell";
import { OnboardingView } from "@/features/onboarding/OnboardingView";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
export function AppGate({ children }: { children: React.ReactNode }) {
  const { booting, profile } = useWorkspace();
  if (booting) return <main className="main-content"><div className="panel panel-pad">Restoring your MyLife workspace…</div></main>;
  if (!profile) return <OnboardingView />;
  return <AppShell>{children}</AppShell>;
}
