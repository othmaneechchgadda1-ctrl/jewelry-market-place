import type { ReactNode } from "react";
const tones = {
  info: "border-champagne/40 bg-champagne-light/40 text-charcoal",
  success: "border-success/30 bg-success/5 text-success",
  error: "border-danger/30 bg-danger/5 text-danger",
  danger: "border-danger/30 bg-danger/5 text-danger",
  warning: "border-warning/30 bg-warning/5 text-warning",
};
export function Alert({ tone = "info", children, title, className = "" }: { tone?: keyof typeof tones; children: ReactNode; title?: string; className?: string }) {
  return (
    <div role={tone === "error" || tone === "danger" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${tones[tone]} ${className}`}>
      {title && <p className="mb-0.5 font-medium">{title}</p>}
      <div>{children}</div>
    </div>
  );
}
