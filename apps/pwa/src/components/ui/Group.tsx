import type { ReactNode } from "react";
import type { Accent } from "@/components/shell/nav";

interface GroupProps {
  title?: string;
  action?: ReactNode;
  tone?: Accent;
  children: ReactNode;
}

export function Group({ title, action, tone, children }: GroupProps) {
  return (
    <section className={`group ${tone ? `tone-${tone}` : ""}`}>
      <div className="group-body">
        {title || action ? (
          <div className="group-head">
            {title ? <h2 className="group-title">{tone ? <span className={`tone-dot tone-${tone}`} aria-hidden="true" /> : null}{title}</h2> : <span />}
            {action}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}
