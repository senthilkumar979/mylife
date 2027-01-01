import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  action?: string;
  cta?: ReactNode;
}

export function EmptyState({ title, action, cta }: EmptyStateProps) {
  return (
    <div className="empty">
      <span className="empty-mark" aria-hidden="true" />
      <p className="empty-title">{title}</p>
      {action ? <p className="empty-copy">{action}</p> : null}
      {cta}
    </div>
  );
}
