import Link from "next/link";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { DisputeReply } from "@/components/orders/buyer-actions";

export default async function AdminDisputeDetail({ params }: PageProps<{ id: string }>) {
  const { locale, dict: d, id } = await pageLocale(params);
  const x = await db.dispute.findUnique({ where: { id }, include: { order: { select: { id: true, number: true } }, sellerOrder: { select: { boutique: { select: { name: true } } } }, messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true, role: true } } } } } });
  if (!x) notFound();
  return (
    <div className="space-y-6">
      <Link className="link text-sm" href={href(locale, "/admin/disputes")}>← {d.admin.disputes.title}</Link>
      <PageHeader title={x.subject} intro={<><Link className="link" href={href(locale, `/admin/orders/${x.order.id}`)} dir="ltr">{x.order.number}</Link>{x.sellerOrder && ` · ${x.sellerOrder.boutique.name}`}</>} actions={<Badge tone={statusTone(x.status)}>{d.admin.disputes.status[x.status]}</Badge>} />
      {x.resolution && <p className="text-sm text-success">{d.admin.disputes.resolution}: {x.resolution}</p>}
      <ol className="space-y-3">{x.messages.map((m) => (
        <li key={m.id} className={`card p-4 text-sm ${m.author.role === "ADMIN" ? "border-champagne" : ""}`}><p className="font-medium">{m.author.name} <span className="text-xs font-normal text-muted">· {m.author.role} · {formatDate(m.createdAt, locale, true)}</span></p><p className="mt-1 whitespace-pre-line">{m.body}</p></li>
      ))}</ol>
      <section className="card p-5"><DisputeReply disputeId={x.id} admin /></section>
    </div>
  );
}
