import React from "react";
import { BOOK_STATUS_LABELS } from "../../utils/format";

const STYLES = {
  uploaded: "text-text-secondary border-border bg-surface",
  extracting: "text-accent border-accent/40 bg-accent/10",
  ready_to_review: "text-text-primary border-border bg-surface-elevated",
  generating_audio: "text-accent border-accent/50 bg-accent/15",
  ready_to_listen: "text-success border-success/40 bg-success/10",
  failed: "text-error border-error/40 bg-error/10",
};

export default function StatusBadge({ status }) {
  const label = BOOK_STATUS_LABELS[status] || status;
  const style = STYLES[status] || STYLES.uploaded;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border tracking-wide ${style}`}
    >
      {label}
    </span>
  );
}
