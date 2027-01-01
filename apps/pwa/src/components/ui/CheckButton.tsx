"use client";

import { Check } from "lucide-react";

interface CheckButtonProps {
  done: boolean;
  label: string;
  disabled?: boolean;
  onToggle: () => void;
}

export function CheckButton({ done, label, disabled, onToggle }: CheckButtonProps) {
  return (
    <button
      type="button"
      className={`check ${done ? "done" : ""}`}
      aria-pressed={done}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
    >
      {done ? <Check size={12} strokeWidth={3} /> : null}
    </button>
  );
}
