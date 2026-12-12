import Link from "next/link";
import { notFound } from "next/navigation";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatDate, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { loadProductForEdit, productFormOptions } from "@/server/queries/seller-products";
import { PageHeader } from "@/components/dashboard/shell";
import { Alert } from "@/components/ui/alert";
import { Badge, statusTone } from "@/components/ui/badges";
import { ProductForm } from "@/components/seller/product-form";
import { ProductStatusButtons } from "@/components/seller/product-status";
import { saveProductAction, previewProductPriceAction, uploadProductImageAction } from "@/app/actions/seller";

export default async function EditProductPage({ params, searchParams }: PageProps<{ id: string }>) {
  const { locale, dict: d, id } = await pageLocale(params);
  const q = await searchParams;
  const { boutique } = await requireSeller(locale);
  const loaded = await loadProductForEdit(boutique.id, id);
  if (!loaded) notFound();
  const { product, value } = loaded;
  const [o, history] = await Promise.all([
    productFormOptions(boutique.id, locale),
    db.priceHistory.findMany({ where: { productId: id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const saved = sp(q.saved);
  return (
    <div>
      <PageHeader
        title={value.translations[value.sourceLocale].title || d.seller.products.editTitle}
        intro={<Badge tone={statusTone(product.status)}>{d.seller.products.status[product.status]}</Badge>}
        actions={
          <>
            {product.status === "PUBLISHED" && <Link className="btn-ghost btn-sm" href={href(locale, `/products/${product.slug}`)} target="_blank">{d.common.open} ↗</Link>}
            <ProductStatusButtons productId={product.id} status={product.status} canPublish={boutique.status === "APPROVED"} />
          </>
        }
      />
      {saved && <div className="mb-6"><Alert tone="success">{saved === "published" ? d.seller.products.published : d.seller.products.savedDraft}</Alert></div>}
      {product.moderationNote && <div className="mb-6"><Alert tone="warning" title={d.admin.products.note}>{product.moderationNote}</Alert></div>}
      <ProductForm
        initial={value} productId={product.id} {...o} canPublish={boutique.status === "APPROVED"} status={product.status}
        save={saveProductAction.bind(null, locale)} preview={previewProductPriceAction} upload={uploadProductImageAction}
      />
      {history.length > 0 && (
        <section className="card mt-8 overflow-hidden">
          <h2 className="px-6 pt-6 font-display text-2xl">{d.seller.gold.history}</h2>
          <div className="overflow-x-auto p-2">
            <table className="table">
              <thead><tr><th>{d.common.date}</th><th>{d.seller.gold.oldPrice}</th><th>{d.seller.gold.newPriceCol}</th><th>{d.common.status}</th></tr></thead>
              <tbody>{history.map((h) => (
                <tr key={h.id}><td>{formatDate(h.createdAt, locale, true)}</td><td className="tabular-nums">{h.previousPrice ? formatPrice(h.previousPrice.toString(), locale) : "—"}</td><td className="tabular-nums">{formatPrice(h.newPrice.toString(), locale)}</td><td className="text-xs text-muted">{h.reason}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
