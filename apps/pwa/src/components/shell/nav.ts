import {
  Bell, BookOpen, CheckCircle2, CircleDollarSign, Flag, Inbox, ListTodo, MoreHorizontal,
  NotebookPen, Settings, StickyNote, Sun, Users
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const primaryNav: NavItem[] = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/routines", label: "Routines", icon: CheckCircle2 },
  { href: "/inbox", label: "Inbox", icon: Inbox }
];

export const moreNav: NavItem[] = [
  { href: "/goals", label: "Goals", icon: Flag },
  { href: "/reading", label: "Reading", icon: BookOpen },
  { href: "/finance", label: "Finance", icon: CircleDollarSign },
  { href: "/notes", label: "Notes", icon: StickyNote },
  { href: "/journal", label: "Journal", icon: NotebookPen },
  { href: "/reminders", label: "Reminders", icon: Bell },
  { href: "/family", label: "Family", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings }
];

export const mobileNav: NavItem[] = [
  ...primaryNav,
  { href: "/more", label: "More", icon: MoreHorizontal }
];
