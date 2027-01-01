"use client";

import Link from "next/link";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { accountNav, lifeNav, primaryNav, type NavItem } from "@/components/shell/nav";
import { formatLongDate } from "@/lib/dates";
import { greetingForHour } from "@/lib/greeting";

interface SidebarProps {
  pathname: string;
  displayName: string;
  syncLabel: string;
  inboxCount: number;
  collapsed: boolean;
  onToggle: () => void;
}

function NavLink({ item, active, count }: { item: NavItem; active: boolean; count?: number }) {
  return (
    <Link className={`nav-item ${active ? "active" : ""}`} href={item.href} title={item.label}>
      <span className={`nav-icon tone-${item.accent}`}><item.icon size={16} /></span>
      <span className="nav-copy">{item.label}</span>
      {count ? <span className="nav-count">{count}</span> : null}
    </Link>
  );
}

export function Sidebar({ pathname, displayName, syncLabel, inboxCount, collapsed, onToggle }: SidebarProps) {
  const isActive = (href: string) => pathname === href;
  const hello = greetingForHour(new Date().getHours());

  return (
    <aside className="sidebar">
      <Link className="brand" href="/today">
        <span className="brand-mark">M</span>
        <span className="brand-copy">
          <span className="brand-name">MyLife</span>
          <span className="brand-meta">Your day, in colour</span>
        </span>
      </Link>
      <div className="sidebar-hello">
        <p className="sidebar-kicker">{formatLongDate()}</p>
        <h2>{hello}.</h2>
      </div>
      <nav className="nav-group" aria-label="Daily">
        <div className="nav-label">Today</div>
        {primaryNav.map(item => <NavLink key={item.href} item={item} active={isActive(item.href)} count={item.href === "/inbox" ? inboxCount : undefined} />)}
      </nav>
      <nav className="nav-group" aria-label="Life">
        <div className="nav-label">Life</div>
        {lifeNav.map(item => <NavLink key={item.href} item={item} active={isActive(item.href)} />)}
      </nav>
      <nav className="nav-group" aria-label="Account">
        <div className="nav-label">You</div>
        {accountNav.map(item => <NavLink key={item.href} item={item} active={isActive(item.href)} />)}
      </nav>
      <button className="nav-item collapse-button" type="button" onClick={onToggle} aria-pressed={collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
        <span className="nav-icon">{collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}</span>
        <span className="collapse-label">{collapsed ? "Expand" : "Collapse"}</span>
      </button>
      <div className="sidebar-bottom">
        <div className="account-name">{displayName}</div>
        <div className="account-meta">{syncLabel}</div>
      </div>
    </aside>
  );
}
