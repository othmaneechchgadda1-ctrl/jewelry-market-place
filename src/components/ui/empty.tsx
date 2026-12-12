import type { ReactNode } from "react";
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="h-10 w-10 rounded-full border border-champagne/50 bg-champagne-light/40" aria-hidden />
      <p className="font-display text-xl text-charcoal">{title}</p>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}
