import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";

export default async function AdminDisputes({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const rows = await db.dispute.findMany({ orderBy: [{ status: "asc" }, { updatedAt: "desc" }], take: 200, include: { order: { select: { number: true } }, openedBy: { select: { name: true } }, _count: { select: { messages: true } } } });
  return (
    <div>
      <PageHeader title={d.admin.disputes.title} />
      {rows.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
        <div className="card overflow-x-auto"><table className="table">
          <thead><tr><th>{d.orders.disputeSubject}</th><th>{d.orders.number}</th><th>{d.seller.orders.customer}</th><th>{d.common.date}</th><th>{d.common.status}</th></tr></thead>
          <tbody>{rows.map((x) => (
            <tr key={x.id}><td><Link className="link" href={href(locale, `/admin/disputes/${x.id}`)}>{x.subject}</Link> <span className="text-xs text-muted">({x._count.messages})</span></td><td dir="ltr">{x.order.number}</td><td>{x.openedBy.name}</td><td className="text-xs">{formatDate(x.updatedAt, locale, true)}</td><td><Badge tone={statusTone(x.status)}>{d.admin.disputes.status[x.status]}</Badge></td></tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}
