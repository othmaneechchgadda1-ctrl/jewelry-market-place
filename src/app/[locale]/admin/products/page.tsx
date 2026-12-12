import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { Act } from "@/components/admin/act";
import { moderateProductAction } from "@/app/actions/admin";
import type { ProductStatus } from "@/generated/prisma/client";

const TABS: ProductStatus[] = ["PENDING_REVIEW", "PUBLISHED", "REJECTED", "REMOVED", "DRAFT", "ARCHIVED"];

export default async function AdminProducts({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const qs = await searchParams;
  const status = TABS.find((t) => t === sp(qs.status)) ?? "PENDING_REVIEW";
  const q = sp(qs.q)?.trim().slice(0, 80);
  const m = d.admin.products;
  const rows = await db.product.findMany({
    where: { status, ...(q ? { translations: { some: { title: { contains: q, mode: "insensitive" } } } } : {}) },
    orderBy: { updatedAt: "desc" }, take: 100,
    include: { translations: true, boutique: { select: { name: true } } },
  });
  return (
    <div>
      <PageHeader title={m.title} actions={<form><input type="hidden" name="status" value={status} /><input name="q" defaultValue={q} placeholder={d.common.search} aria-label={d.common.search} className="input w-56 py-1.5 text-sm" /></form>} />
      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        {TABS.map((t) => <Link key={t} href={href(locale, `/admin/products?status=${t}`)} className={`rounded-full px-3 py-1 ${status === t ? "bg-charcoal text-cream" : "bg-sand"}`}>{d.seller.products.status[t]}</Link>)}
      </div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>{d.seller.form.title}</th><th>{d.nav.boutiques}</th><th>{d.seller.products.price}</th><th>{d.common.status}</th><th>{d.common.actions}</th></tr></thead>
          <tbody>{rows.map((p) => {
            const t = p.translations.find((x) => x.locale === locale) ?? p.translations[0];
            return (
              <tr key={p.id}>
                <td>{p.status === "PUBLISHED" ? <Link className="link" href={href(locale, `/products/${p.slug}`)} target="_blank">{t?.title}</Link> : t?.title}{p.moderationNote && <p className="text-xs text-danger">{p.moderationNote}</p>}</td>
                <td className="text-sm">{p.boutique.name}</td>
                <td className="tabular-nums">{formatPrice(p.finalPrice.toString(), locale)}</td>
                <td><Badge tone={statusTone(p.status)}>{d.seller.products.status[p.status]}</Badge></td>
                <td className="space-y-1">
                  {p.status === "PENDING_REVIEW" && <Act action={moderateProductAction.bind(null, p.id, "APPROVE")} label={m.approve} className="btn-primary btn-sm" />}
                  {p.status === "PENDING_REVIEW" && <Act action={moderateProductAction.bind(null, p.id, "REJECT")} label={m.reject} input={m.note} inputRequired />}
                  {p.status !== "REMOVED" && <Act action={moderateProductAction.bind(null, p.id, "REMOVE")} label={m.remove} className="btn-danger btn-sm" input={m.note} inputRequired confirm />}
                  {p.status === "REMOVED" && <Act action={moderateProductAction.bind(null, p.id, "RESTORE")} label={m.restore} />}
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </div>
  );
}
