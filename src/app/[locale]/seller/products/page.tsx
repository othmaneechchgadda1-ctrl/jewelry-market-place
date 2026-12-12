import Link from "next/link";
import Image from "next/image";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatPrice, formatWeight, href } from "@/i18n";
import { db } from "@/lib/db";
import { mediaUrl } from "@/server/storage";
import { requireSeller } from "@/server/seller-context";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { EmptyState } from "@/components/ui/empty";
import { ProductStatusButtons } from "@/components/seller/product-status";
import type { ProductStatus } from "@/generated/prisma/client";

const STATUSES: ProductStatus[] = ["DRAFT", "PENDING_REVIEW", "PUBLISHED", "REJECTED", "ARCHIVED", "REMOVED"];

export default async function SellerProductsPage({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const q = await searchParams;
  const { boutique } = await requireSeller(locale);
  const p = d.seller.products;
  const status = STATUSES.find((s) => s === sp(q.status));
  const term = sp(q.q)?.trim().slice(0, 80);
  const [products, counts] = await Promise.all([
    db.product.findMany({
      where: {
        boutiqueId: boutique.id, ...(status ? { status } : {}),
        ...(term ? { OR: [{ translations: { some: { title: { contains: term, mode: "insensitive" } } } }, { sku: { contains: term, mode: "insensitive" } }] } : {}),
      },
      orderBy: { updatedAt: "desc" }, take: 200,
      include: { translations: true, images: { where: { isMain: true }, take: 1 }, metal: { include: { translations: true } } },
    }),
    db.product.groupBy({ by: ["status"], where: { boutiqueId: boutique.id }, _count: true }),
  ]);
  const count = (s?: ProductStatus) => (s ? counts.find((c) => c.status === s)?._count ?? 0 : counts.reduce((a, c) => a + c._count, 0));
  const tabHref = (s?: string) => href(locale, `/seller/products${s ? `?status=${s}` : ""}`);
  return (
    <div>
      <PageHeader title={p.title} actions={<Link className="btn-primary btn-sm" href={href(locale, "/seller/products/new")}>+ {p.new}</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={tabHref()} className={`rounded-full px-3 py-1 text-xs ${!status ? "bg-charcoal text-cream" : "bg-sand"}`}>{d.common.all} ({count()})</Link>
        {STATUSES.filter((s) => count(s) > 0).map((s) => (
          <Link key={s} href={tabHref(s)} className={`rounded-full px-3 py-1 text-xs ${status === s ? "bg-charcoal text-cream" : "bg-sand"}`}>{p.status[s]} ({count(s)})</Link>
        ))}
        <form className="ms-auto" action={href(locale, "/seller/products")}>
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={term} placeholder={d.common.search} className="input w-56 py-1.5 text-sm" aria-label={d.common.search} />
        </form>
      </div>
      {products.length === 0 ? <EmptyState title={p.empty}><Link className="btn-primary mt-2" href={href(locale, "/seller/products/new")}>{p.new}</Link></EmptyState> : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th /><th>{d.seller.form.title}</th><th>{d.seller.form.metal}</th><th>{p.price}</th><th>{p.stock}</th><th>{p.views}</th><th>{d.common.status}</th><th>{d.common.actions}</th></tr></thead>
            <tbody>
              {products.map((x) => {
                const t = x.translations.find((y) => y.locale === locale) ?? x.translations.find((y) => y.locale === x.sourceLocale) ?? x.translations[0];
                const img = mediaUrl(x.images[0]?.storageKey);
                const sellable = x.quantityAvailable - x.quantityReserved;
                return (
                  <tr key={x.id}>
                    <td className="w-14">{img ? <Image src={img} alt="" width={48} height={48} className="h-12 w-12 rounded-lg object-cover" /> : <div className="h-12 w-12 rounded-lg bg-sand" />}</td>
                    <td><Link className="link font-medium" href={href(locale, `/seller/products/${x.id}`)}>{t?.title ?? x.slug}</Link>{x.sku && <p className="text-xs text-muted" dir="ltr">{x.sku}</p>}</td>
                    <td className="text-sm">{x.metal.translations.find((m) => m.locale === locale)?.name ?? x.metal.code}<p className="text-xs text-muted">{formatWeight(x.totalWeight.toString(), locale)}</p></td>
                    <td className="tabular-nums">{formatPrice(x.finalPrice.toString(), locale)}{x.priceOverride && <p className="text-[11px] text-warning">{d.seller.form.override}</p>}</td>
                    <td className="tabular-nums"><span className={sellable <= x.lowStockThreshold ? "text-warning" : ""}>{sellable}</span>{x.quantityReserved > 0 && <span className="text-xs text-muted"> (+{x.quantityReserved})</span>}</td>
                    <td className="tabular-nums">{x.viewCount}</td>
                    <td><Badge tone={statusTone(x.status)}>{p.status[x.status]}</Badge></td>
                    <td><ProductStatusButtons compact productId={x.id} status={x.status} canPublish={boutique.status === "APPROVED"} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
