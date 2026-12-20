"use client";

import type { Notice } from "@/types/domain";

interface NoticeBannerProps {
  notice: Notice;
  onDismiss: () => void;
}

export function NoticeBanner({ notice, onDismiss }: NoticeBannerProps) {
  return (
    <div className={`notice ${notice.kind}`} role="status" aria-live="polite">
      <span>{notice.text}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss message">×</button>
    </div>
  );
}
