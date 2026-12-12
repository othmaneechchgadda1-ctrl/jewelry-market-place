import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badges";
import { InventoryAdjust } from "@/components/seller/inventory-adjust";

export default async function InventoryPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const i = d.seller.inventory;
  const [products, log] = await Promise.all([
    db.product.findMany({ where: { boutiqueId: boutique.id, status: { not: "REMOVED" } }, orderBy: { updatedAt: "desc" }, include: { translations: true } }),
    db.inventoryAdjustment.findMany({ where: { product: { boutiqueId: boutique.id } }, orderBy: { createdAt: "desc" }, take: 40, include: { product: { include: { translations: true } } } }),
  ]);
  const title = (p: { translations: { locale: string; title: string }[]; sourceLocale: string; slug: string }) =>
    (p.translations.find((t) => t.locale === locale) ?? p.translations.find((t) => t.locale === p.sourceLocale))?.title ?? p.slug;
  return (
    <div className="space-y-8">
      <PageHeader title={i.title} />
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>{d.seller.form.title}</th><th>{i.available}</th><th>{i.reserved}</th><th>{i.sellable}</th><th>{i.sold}</th><th>{i.adjust}</th></tr></thead>
          <tbody>
            {products.map((p) => {
              const sellable = p.quantityAvailable - p.quantityReserved;
              return (
                <tr key={p.id}>
                  <td><Link className="link" href={href(locale, `/seller/products/${p.id}`)}>{title(p)}</Link> {sellable <= p.lowStockThreshold && <Badge tone={sellable <= 0 ? "danger" : "warning"}>{i.low}</Badge>}</td>
                  <td className="tabular-nums">{p.quantityAvailable}</td>
                  <td className="tabular-nums">{p.quantityReserved}</td>
                  <td className="tabular-nums font-medium">{sellable}</td>
                  <td className="tabular-nums">{p.quantitySold}</td>
                  <td><InventoryAdjust productId={p.id} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section className="card overflow-hidden">
        <h2 className="px-6 pt-6 font-display text-2xl">{i.log}</h2>
        <div className="overflow-x-auto p-2">
          <table className="table">
            <thead><tr><th>{d.common.date}</th><th>{d.seller.form.title}</th><th>{i.delta}</th><th>{d.common.status}</th><th>{i.reason}</th></tr></thead>
            <tbody>{log.map((l) => (
              <tr key={l.id}><td>{formatDate(l.createdAt, locale, true)}</td><td>{title(l.product)}</td><td className={`tabular-nums ${l.delta > 0 ? "text-success" : "text-danger"}`} dir="ltr">{l.delta > 0 ? "+" : ""}{l.delta}</td><td className="text-xs text-muted">{l.type}</td><td className="text-sm">{l.reason}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
