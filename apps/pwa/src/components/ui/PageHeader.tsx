import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  status?: string;
  action?: ReactNode;
}

export function PageHeader({ eyebrow, title, status, action }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="large-title">{title}</h1>
        {status ? <p className="status-line">{status}</p> : null}
      </div>
      {action ? <div className="header-actions">{action}</div> : null}
    </header>
  );
}
