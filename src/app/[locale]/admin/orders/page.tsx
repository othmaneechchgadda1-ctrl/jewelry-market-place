import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatDate, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";

export default async function AdminOrders({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const q = sp((await searchParams).q)?.trim().slice(0, 40);
  const rows = await db.order.findMany({
    where: q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { contactEmail: { contains: q, mode: "insensitive" } }] } : {},
    orderBy: { createdAt: "desc" }, take: 200, include: { sellerOrders: { select: { boutique: { select: { name: true } } } } },
  });
  return (
    <div>
      <PageHeader title={d.admin.nav.orders} actions={<form><input name="q" defaultValue={q} placeholder={d.orders.number} aria-label={d.common.search} className="input w-56 py-1.5 text-sm" /></form>} />
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>{d.orders.number}</th><th>{d.common.date}</th><th>{d.seller.orders.customer}</th><th>{d.nav.boutiques}</th><th>{d.orders.total}</th><th>{d.common.status}</th></tr></thead>
          <tbody>{rows.map((o) => (
            <tr key={o.id}>
              <td><Link className="link" href={href(locale, `/admin/orders/${o.id}`)} dir="ltr">{o.number}</Link></td>
              <td className="text-xs">{formatDate(o.createdAt, locale, true)}</td>
              <td className="text-sm">{o.contactName}<p className="text-xs text-muted">{o.city}</p></td>
              <td className="text-sm">{o.sellerOrders.map((s) => s.boutique.name).join(", ")}</td>
              <td className="tabular-nums">{formatPrice(o.totalAmount.toString(), locale)}</td>
              <td><Badge tone={statusTone(o.status)}>{d.orders.status[o.status]}</Badge> <span className="text-xs text-muted">{d.orders.paymentStatus[o.paymentStatus]}</span></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
