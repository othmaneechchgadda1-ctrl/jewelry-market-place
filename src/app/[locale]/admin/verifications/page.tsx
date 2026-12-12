import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { fmt, formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { EmptyState } from "@/components/ui/empty";
import type { BoutiqueStatus } from "@/generated/prisma/client";

const TABS: BoutiqueStatus[] = ["PENDING_VERIFICATION", "INFO_REQUESTED", "DRAFT", "REJECTED", "APPROVED", "SUSPENDED"];

export default async function VerificationsPage({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const q = await searchParams;
  const status = TABS.find((t) => t === sp(q.status)) ?? "PENDING_VERIFICATION";
  const [rows, counts] = await Promise.all([
    db.boutique.findMany({
      where: { status }, orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }], take: 100,
      include: { owner: { select: { name: true, email: true } }, documents: { select: { status: true, type: true } } },
    }),
    db.boutique.groupBy({ by: ["status"], _count: true }),
  ]);
  const v = d.admin.verify;
  return (
    <div>
      <PageHeader title={v.title} />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t} href={href(locale, `/admin/verifications?status=${t}`)} className={`rounded-full px-3 py-1 text-xs ${status === t ? "bg-charcoal text-cream" : "bg-sand"}`}>
            {d.seller.status[t]} ({counts.find((c) => c.status === t)?._count ?? 0})
          </Link>
        ))}
      </div>
      {rows.length === 0 ? <EmptyState title={v.empty} /> : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>{d.seller.register.boutiqueName}</th><th>{v.owner}</th><th>{d.seller.register.city}</th><th>{v.documents}</th><th>{d.common.date}</th><th>{d.common.status}</th></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td><Link className="link font-medium" href={href(locale, `/admin/verifications/${b.id}`)}>{b.name}</Link></td>
                  <td className="text-sm">{b.owner.name}<p className="text-xs text-muted" dir="ltr">{b.owner.email}</p></td>
                  <td>{b.city}</td>
                  <td className="text-sm">{b.documents.length} · <span className="text-success">{b.documents.filter((x) => x.status === "ACCEPTED").length}✓</span> <span className="text-warning">{b.documents.filter((x) => x.status === "PENDING").length}…</span></td>
                  <td className="text-sm">{b.submittedAt ? fmt(v.submittedAt, { date: formatDate(b.submittedAt, locale) }) : formatDate(b.createdAt, locale)}</td>
                  <td><Badge tone={statusTone(b.status)}>{d.seller.status[b.status]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
