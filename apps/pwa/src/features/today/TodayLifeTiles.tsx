import Link from "next/link";
import { BookOpen, CircleDollarSign, Flag, NotebookPen } from "lucide-react";

export function TodayLifeTiles() {
  return (
    <div className="shortcut-grid">
      <Link className="shortcut-card tone-steel" href="/reading"><span className="icon-tile tone-steel"><BookOpen size={18} /></span><strong>Reading</strong><span>Books and pages</span></Link>
      <Link className="shortcut-card tone-sage" href="/finance"><span className="icon-tile tone-sage"><CircleDollarSign size={18} /></span><strong>Finance</strong><span>Income and spending</span></Link>
      <Link className="shortcut-card tone-plum" href="/journal"><span className="icon-tile tone-plum"><NotebookPen size={18} /></span><strong>Journal</strong><span>Today’s reflection</span></Link>
      <Link className="shortcut-card tone-plum" href="/goals"><span className="icon-tile tone-plum"><Flag size={18} /></span><strong>Goals</strong><span>Milestones in view</span></Link>
    </div>
  );
}
