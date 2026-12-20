interface EmptyStateProps {
  title: string;
  action?: string;
}

export function EmptyState({ title, action }: EmptyStateProps) {
  return (
    <div className="empty">
      <p>{title}</p>
      {action ? <p className="muted small">{action}</p> : null}
    </div>
  );
}
