import { ProgressRing } from "@/components/ui/ProgressRing";

interface TodayHeroProps {
  date: string;
  greeting: string;
  done: number;
  total: number;
  taskCount: number;
}

export function TodayHero({ date, greeting, done, total, taskCount }: TodayHeroProps) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  const title = total === 0 ? "Start with one small routine." : done === total ? "You showed up for today." : done > 0 ? "Good progress. Keep your rhythm." : "Make room for what matters.";
  const copy = total === 0
    ? "Add a routine to build a rhythm you can return to."
    : done === total
      ? "All of today's routines are complete. Take a moment to recognise that."
      : `${total - done} of ${total} routines still need attention today.`;

  return (
    <section className="hero-card">
      <div className="hero-copy-block">
        <p className="hero-kicker">{date}</p>
        <h1 className="hero-title">{greeting}</h1>
        <p className="hero-copy">{title} {copy}{taskCount ? ` ${taskCount} task${taskCount === 1 ? " also needs" : "s also need"} a look.` : ""} A little progress adds up.</p>
        <div className="hero-stats">
          <div className="hero-stat"><strong>{done}/{total}</strong><span>Routines complete</span></div>
          <div className="hero-divider" />
          <div className="hero-stat"><strong>{total === 0 ? "—" : `${percent}%`}</strong><span>{total === 0 ? "Get started" : "Daily progress"}</span></div>
        </div>
      </div>
      <div className="hero-ring">
        <ProgressRing value={percent} label="Routine progress" caption={total === 0 ? "Start" : "Today"} tone="sage" />
      </div>
    </section>
  );
}
