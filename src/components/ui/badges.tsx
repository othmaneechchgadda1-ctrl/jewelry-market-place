import { VerifiedIcon } from "./icons";
import type { ReactNode } from "react";

export function VerifiedBadge({ label, compact }: { label: string; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 text-champagne-dark" title={label}>
      <VerifiedIcon size={compact ? 15 : 18} />
      {!compact && <span className="text-xs font-medium">{label}</span>}
      {compact && <span className="sr-only">{label}</span>}
    </span>
  );
}

const tones = {
  neutral: "bg-sand text-ink",
  gold: "bg-champagne-light text-champagne-dark",
  success: "bg-success/10 text-success",
  danger: "bg-danger/10 text-danger",
  warning: "bg-warning/10 text-warning",
  dark: "bg-charcoal text-cream",
} as const;

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: keyof typeof tones }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function statusTone(status: string): keyof typeof tones {
  if (["APPROVED", "PUBLISHED", "DELIVERED", "PAID", "ACCEPTED", "RESOLVED", "COMPLETED", "ACTIVE", "IN_STOCK"].includes(status)) return "success";
  if (["REJECTED", "SUSPENDED", "CANCELLED", "REMOVED", "FAILED", "OUT_OF_STOCK", "HIDDEN"].includes(status)) return "danger";
  if (["PENDING", "PENDING_VERIFICATION", "PENDING_REVIEW", "INFO_REQUESTED", "OPEN", "IN_REVIEW"].includes(status)) return "warning";
  if (["SHIPPED", "PREPARING"].includes(status)) return "gold";
  return "neutral";
}
