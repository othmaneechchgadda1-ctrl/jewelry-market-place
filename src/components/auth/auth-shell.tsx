import type { ReactNode } from "react";
export function AuthShell({ title, children, footer, intro }: { title: string; children: ReactNode; footer?: ReactNode; intro?: ReactNode }) {
  return (
    <div className="container-page flex justify-center py-14 sm:py-20">
      <div className="w-full max-w-md">
        <div className="card p-7 sm:p-9">
          <h1 className="font-display text-3xl text-charcoal">{title}</h1>
          {intro && <div className="mt-2 text-sm text-muted">{intro}</div>}
          <div className="mt-7">{children}</div>
        </div>
        {footer && <div className="mt-5 text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}
