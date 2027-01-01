import {
  Bell, BookOpen, CheckCircle2, CircleDollarSign, Flag, Inbox, ListTodo, MoreHorizontal,
  NotebookPen, Settings, StickyNote, Sun, Users
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type Accent = "sage" | "fern" | "steel" | "indigo" | "plum";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  accent: Accent;
  detail?: string;
}

export const primaryNav: NavItem[] = [
  { href: "/today", label: "Today", icon: Sun, accent: "steel" },
  { href: "/tasks", label: "Tasks", icon: ListTodo, accent: "indigo" },
  { href: "/inbox", label: "Inbox", icon: Inbox, accent: "steel" },
  { href: "/routines", label: "Routines", icon: CheckCircle2, accent: "sage" }
];

export const lifeNav: NavItem[] = [
  { href: "/goals", label: "Goals", icon: Flag, accent: "plum", detail: "Milestones and linked tasks" },
  { href: "/reading", label: "Reading", icon: BookOpen, accent: "steel", detail: "Books and pages" },
  { href: "/finance", label: "Finance", icon: CircleDollarSign, accent: "sage", detail: "Income, spending, budgets" },
  { href: "/notes", label: "Notes", icon: StickyNote, accent: "indigo", detail: "Knowledge you can find again" },
  { href: "/journal", label: "Journal", icon: NotebookPen, accent: "plum", detail: "Private daily reflection" },
  { href: "/reminders", label: "Reminders", icon: Bell, accent: "fern", detail: "Alerts for this family" }
];

export const accountNav: NavItem[] = [
  { href: "/family", label: "Family", icon: Users, accent: "plum", detail: "Devices and pairing" },
  { href: "/settings", label: "Settings", icon: Settings, accent: "indigo", detail: "Appearance, backup, widgets" }
];

export const moreNav: NavItem[] = [...lifeNav, ...accountNav];

export const mobileNav: NavItem[] = [
  ...primaryNav.slice(0, 3),
  primaryNav[3],
  { href: "/more", label: "Life", icon: MoreHorizontal, accent: "fern" }
];

export function accentForPath(pathname: string): Accent {
  const match = [...primaryNav, ...moreNav].find(item => item.href === pathname);
  if (match) return match.accent;
  if (pathname === "/more") return "fern";
  return "indigo";
}
