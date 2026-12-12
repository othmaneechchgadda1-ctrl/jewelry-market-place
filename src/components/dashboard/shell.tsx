import type { ReactNode } from "react";
import { DashboardNav, type DashLink } from "./nav";

export function DashboardShell({ title, links, children, banner }: { title: string; links: DashLink[]; children: ReactNode; banner?: ReactNode }) {
  return (
    <div className="container-page py-8 lg:py-12">
      <div className="grid gap-8 lg:grid-cols-[230px_1fr]">
        <aside>
          <DashboardNav links={links} title={title} />
        </aside>
        <div className="min-w-0">
          {banner}
          {children}
        </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl">{title}</h1>
        {intro && <p className="mt-2 text-sm text-muted">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card p-5">
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-2 font-display text-3xl tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
