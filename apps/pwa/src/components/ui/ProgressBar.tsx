import type { Accent } from "@/components/shell/nav";

interface ProgressBarProps {
  value: number;
  label: string;
  tone?: Accent;
}

export function ProgressBar({ value, label, tone = "steel" }: ProgressBarProps) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`progress-track tone-${tone}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div className="progress-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
