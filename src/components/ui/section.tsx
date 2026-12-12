import Link from "next/link";
import type { ReactNode } from "react";
export function Section({ eyebrow, title, action, children, className = "" }: { eyebrow?: string; title: string; action?: { label: string; href: string }; children: ReactNode; className?: string }) {
  return (
    <section className={`container-page py-12 sm:py-16 ${className}`}>
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h2 className="font-display text-3xl text-charcoal sm:text-4xl">{title}</h2>
        </div>
        {action && <Link href={action.href} className="link shrink-0 text-sm">{action.label} →</Link>}
      </div>
      {children}
    </section>
  );
}
