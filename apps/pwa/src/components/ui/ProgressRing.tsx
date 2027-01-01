import type { Accent } from "@/components/shell/nav";

interface ProgressRingProps {
  value: number;
  label: string;
  size?: number;
  tone?: Accent;
  caption?: string;
}

export function ProgressRing({ value, label, size = 120, tone = "sage", caption }: ProgressRingProps) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));
  const stroke = size >= 100 ? 10 : 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className={`progress-ring tone-${tone}`} role="img" aria-label={`${label}: ${percent}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
        <circle
          className="ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="ring-center">
        <strong>{percent}%</strong>
        {caption ? <span>{caption}</span> : null}
      </div>
    </div>
  );
}
