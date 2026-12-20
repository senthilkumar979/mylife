"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { moreNav, mobileNav, primaryNav } from "@/components/shell/nav";
import { NoticeBanner } from "@/components/ui/NoticeBanner";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, notice, setNotice, online, pendingCount } = useWorkspace();
  if (!profile) return null;
  const isActive = (href: string) => pathname === href || (href === "/more" && moreNav.some(item => item.href === pathname));
  const syncLabel = !online ? "Offline · changes stay on this device" : pendingCount > 0 ? `${pendingCount} change${pendingCount === 1 ? "" : "s"} waiting to sync` : "Synced";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Sparkles size={18} /></div>MyLife</div>
        <div className="nav-group">
          <div className="nav-label">Workspace</div>
          {primaryNav.map(item => <Link key={item.href} className={`nav-item ${isActive(item.href) ? "active" : ""}`} href={item.href}><item.icon size={17} />{item.label}</Link>)}
        </div>
        <div className="nav-group">
          <div className="nav-label">Life</div>
          {moreNav.map(item => <Link key={item.href} className={`nav-item ${isActive(item.href) ? "active" : ""}`} href={item.href}><item.icon size={17} />{item.label}</Link>)}
        </div>
        <div className="sidebar-bottom">
          <div style={{ fontWeight: 800, fontSize: 12, marginBottom: 5 }}>{profile.displayName}</div>
          <div className="muted small">{profile.role === "owner" ? "Family owner" : "Family member"} · {syncLabel}</div>
        </div>
      </aside>
      <main className="main-content">
        <div className="topbar">
          <div className="sync-status" aria-live="polite">{syncLabel}</div>
          <div className="profile-chip"><div className="avatar">{profile.displayName.slice(0, 1).toUpperCase()}</div><span>{profile.displayName}</span></div>
        </div>
        {notice ? <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} /> : null}
        {children}
        <footer className="footer"><span>{syncLabel}</span><span>MyLife · Private by design</span></footer>
      </main>
      <nav className="mobile-nav" aria-label="Primary">
        {mobileNav.map(item => <Link key={item.href} className={isActive(item.href) ? "active" : ""} href={item.href}><item.icon size={18} />{item.label}</Link>)}
      </nav>
    </div>
  );
}
