import Link from "next/link";
import { ArrowUpRight, BookOpen, CircleDollarSign, Flag, NotebookPen } from "lucide-react";

const destinations = [
  { href: "/reading", title: "Reading", description: "Books and pages", tone: "steel", Icon: BookOpen },
  { href: "/finance", title: "Finance", description: "Income and spending", tone: "sage", Icon: CircleDollarSign },
  { href: "/journal", title: "Journal", description: "Thoughts and reflection", tone: "plum", Icon: NotebookPen },
  { href: "/goals", title: "Goals", description: "Milestones in view", tone: "indigo", Icon: Flag },
] as const;

export function TodayLifeTiles() {
  return (
    <nav className="shortcut-grid" aria-label="Personal spaces">
      {destinations.map(({ href, title, description, tone, Icon }) => (
        <Link className={`shortcut-card tone-${tone}`} href={href} key={href}>
          <span className={`icon-tile tone-${tone}`} aria-hidden="true"><Icon size={18} strokeWidth={1.8} /></span>
          <span className="shortcut-copy"><strong>{title}</strong><span>{description}</span></span>
          <ArrowUpRight className="shortcut-arrow" size={17} aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}
