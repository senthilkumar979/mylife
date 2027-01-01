interface TodayHeroProps {
  date: string;
  greeting: string;
  done: number;
  total: number;
  taskCount: number;
}

export function TodayHero({ date, greeting, done, total, taskCount }: TodayHeroProps) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  const status = total === 0 ? "No routines scheduled today" : `${done} of ${total} routines complete`;

  return (
    <section className="dashboard-overview" aria-label="Today overview">
      <header className="dashboard-heading">
        <p className="eyebrow">{date}</p>
        <h1 className="large-title">{greeting}</h1>
        <p className="status-line">{status}. {taskCount ? `${taskCount} task${taskCount === 1 ? "" : "s"} need attention.` : "Make space for what matters."}</p>
        {total > 0 ? (
          <div className="today-progress" role="progressbar" aria-label="Routine completion" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <span className="today-progress-fill" style={{ width: `${percent}%` }} />
          </div>
        ) : null}
      </header>
      <div className="dashboard-metrics" aria-label="Daily summary">
        <article className="metric-card">
          <span>Routines</span>
          <strong>{done}<small> / {total}</small></strong>
          <small>{total ? `${percent}% completed` : "Nothing scheduled"}</small>
        </article>
        <article className="metric-card">
          <span>Tasks to review</span>
          <strong>{taskCount}</strong>
          <small>{taskCount ? "Due today or overdue" : "You're all caught up"}</small>
        </article>
      </div>
    </section>
  );
}
