interface TodayHeroProps {
  date: string;
  greeting: string;
  done: number;
  total: number;
  taskCount: number;
}

export function TodayHero({ date, greeting, done, total, taskCount }: TodayHeroProps) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  const status = total === 0 ? "No routines scheduled" : `${done} of ${total} routines complete`;

  return (
    <section className="dashboard-overview" aria-label="Today overview">
      <header className="dashboard-heading">
        <div>
          <p className="eyebrow">{date}</p>
          <h1 className="large-title">{greeting}</h1>
          <p className="status-line">{status}{taskCount ? ` · ${taskCount} task${taskCount === 1 ? "" : "s"} need attention` : " · Your day at a glance"}</p>
        </div>
      </header>
      <div className="dashboard-metrics">
        <article className="metric-card"><span>Routines complete</span><strong>{done}<small> / {total}</small></strong><div className="metric-track"><span style={{ width: `${percent}%` }} /></div></article>
        <article className="metric-card"><span>Completion</span><strong>{total ? `${percent}%` : "—"}</strong><small>{total ? "Daily routine progress" : "Add a routine to begin"}</small></article>
        <article className="metric-card"><span>Tasks to review</span><strong>{taskCount}</strong><small>Due today or overdue</small></article>
      </div>
    </section>
  );
}
