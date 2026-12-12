import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatDate, formatNumber, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";

export default async function AdminBoutiques({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const q = sp((await searchParams).q)?.trim().slice(0, 80);
  const rows = await db.boutique.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] } : {},
    orderBy: { createdAt: "desc" }, take: 200, include: { owner: { select: { email: true } } },
  });
  return (
    <div>
      <PageHeader title={d.admin.nav.boutiques} actions={<form><input name="q" defaultValue={q} placeholder={d.common.search} aria-label={d.common.search} className="input w-56 py-1.5 text-sm" /></form>} />
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>{d.seller.register.boutiqueName}</th><th>{d.seller.register.city}</th><th>{d.admin.verify.owner}</th><th>{d.seller.nav.products}</th><th>{d.seller.overview.rating}</th><th>{d.seller.overview.totalSales}</th><th>{d.common.date}</th><th>{d.common.status}</th></tr></thead>
          <tbody>{rows.map((b) => (
            <tr key={b.id}>
              <td><Link className="link font-medium" href={href(locale, `/admin/verifications/${b.id}`)}>{b.name}</Link></td>
              <td>{b.city}</td><td className="text-xs" dir="ltr">{b.owner.email}</td>
              <td className="tabular-nums">{b.publishedProductCount}</td>
              <td className="tabular-nums">{b.combinedRating ? formatNumber(Number(b.combinedRating), locale, 2) : "—"} <span className="text-xs text-muted">({b.marketplaceReviewCount})</span></td>
              <td className="tabular-nums">{b.salesCount}</td>
              <td className="text-xs">{formatDate(b.createdAt, locale)}</td>
              <td><Badge tone={statusTone(b.status)}>{d.seller.status[b.status]}</Badge></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
