"use client";

import { AppShell } from "@/components/shell/AppShell";
import { ConfirmProvider } from "@/components/ui/ConfirmDialog";
import { OnboardingView } from "@/features/onboarding/OnboardingView";
import { CaptureProvider } from "@/features/capture/CaptureProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";

export function AppGate({ children }: { children: React.ReactNode }) {
  const { booting, bootError, retryBoot, profile } = useWorkspace();
  if (booting && !profile) {
    return (
      <main className="boot" aria-busy="true" aria-label="Opening MyLife">
        <div className="sr-only" role="status">Opening your saved MyLife workspace.</div>
        <div className="boot-layout">
          <div className="boot-top"><div className="skeleton" style={{ width: "7rem" }} /><div className="skeleton" style={{ width: "5rem" }} /></div>
          <section className="boot-hero" aria-hidden="true"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></section>
          <div className="boot-grid" aria-hidden="true">
            {[0, 1].map(group => <section className="boot-group" key={group}><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></section>)}
          </div>
        </div>
      </main>
    );
  }
  if (!profile && bootError) {
    return <main className="boot"><section className="boot-error" role="alert"><p className="eyebrow">MyLife</p><h1 className="large-title">Couldn’t open your day</h1><p>{bootError}</p><button className="primary-button" type="button" onClick={retryBoot}>Try again</button></section></main>;
  }
  if (!profile) return <OnboardingView />;
  return <ConfirmProvider><CaptureProvider><AppShell>{children}</AppShell></CaptureProvider></ConfirmProvider>;
}
