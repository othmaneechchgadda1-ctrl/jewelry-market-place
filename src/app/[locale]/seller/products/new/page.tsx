import { pageLocale, type PageProps } from "@/lib/page";
import { requireSeller } from "@/server/seller-context";
import { productFormOptions } from "@/server/queries/seller-products";
import { PageHeader } from "@/components/dashboard/shell";
import { ProductForm } from "@/components/seller/product-form";
import { emptyProduct } from "@/components/seller/product-form-value";
import { saveProductAction, previewProductPriceAction, uploadProductImageAction } from "@/app/actions/seller";

export default async function NewProductPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const o = await productFormOptions(boutique.id, locale);
  const gold = o.metals.find((m) => m.code === "GOLD_18K") ?? o.metals[0];
  const initial = emptyProduct(locale, { metalId: gold?.id ?? "", categoryId: o.categories[0]?.id ?? "", ruleId: null });
  return (
    <div>
      <PageHeader title={d.seller.products.createTitle} />
      <ProductForm
        initial={initial} productId={null} {...o} canPublish={boutique.status === "APPROVED"}
        save={saveProductAction.bind(null, locale)} preview={previewProductPriceAction} upload={uploadProductImageAction}
      />
    </div>
  );
}
