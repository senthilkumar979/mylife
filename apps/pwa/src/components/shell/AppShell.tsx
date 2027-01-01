"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { Sidebar } from "@/components/shell/Sidebar";
import { accentForPath, mobileNav, moreNav, primaryNav } from "@/components/shell/nav";
import { NoticeBanner } from "@/components/ui/NoticeBanner";
import { useCapture } from "@/features/capture/CaptureProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { recordsOfKind } from "@/lib/records/query";

const SIDEBAR_KEY = "mylife-sidebar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, records, notice, setNotice, online, pendingCount } = useWorkspace();
  const { openCapture } = useCapture();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const isActive = (href: string) => pathname === href || (href === "/more" && moreNav.some(item => item.href === pathname));
  const syncLabel = !online ? "Offline" : pendingCount > 0 ? `${pendingCount} waiting to sync` : "Synced";
  const inboxCount = recordsOfKind(records, "capture").filter(item => (item.data.status ?? "inbox") === "inbox").length;
  const pageTitle = [...primaryNav, ...moreNav].find(item => item.href === pathname)?.label ?? (pathname === "/more" ? "Life" : "MyLife");

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === "collapsed");
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleSidebar() {
    setCollapsed(current => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "open");
      return next;
    });
  }

  if (!profile) return null;

  return (
    <div className={`app-shell ${collapsed ? "collapsed" : ""}`} data-accent={accentForPath(pathname)}>
      <div className="ambient" aria-hidden="true">
        <span className="ambient-orb sage" />
        <span className="ambient-orb steel" />
      </div>
      <Sidebar pathname={pathname} displayName={profile.displayName} syncLabel={syncLabel} inboxCount={inboxCount} collapsed={collapsed} onToggle={toggleSidebar} />
      <main className="main-content">
        <div className="topbar">
          <div>
            <p className="topbar-kicker">{pageTitle}</p>
            <span className="sync-quiet" aria-live="polite">{syncLabel}</span>
          </div>
          <button className="icon-button" type="button" aria-label="Search" onClick={() => setPaletteOpen(true)}><Search size={18} /></button>
        </div>
        <div className="page">
          <div className="workspace-header">
            <button className="search-trigger" type="button" onClick={() => setPaletteOpen(true)}>
              <Search size={16} /> Search pages, tasks, notes
              <kbd>⌘K</kbd>
            </button>
            <button className="primary-button header-capture" type="button" onClick={openCapture}><Plus size={16} /> Capture</button>
          </div>
          {notice ? <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} /> : null}
          {children}
        </div>
      </main>
      <button className="fab" type="button" aria-label="Capture a thought" onClick={openCapture}><Plus size={24} /></button>
      <nav className="mobile-nav" aria-label="Primary">
        {mobileNav.map(item => (
          <Link key={item.href} className={isActive(item.href) ? "active" : ""} href={item.href}>
            <item.icon size={18} />
            {item.label}
          </Link>
        ))}
      </nav>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onCapture={openCapture} />
    </div>
  );
}
