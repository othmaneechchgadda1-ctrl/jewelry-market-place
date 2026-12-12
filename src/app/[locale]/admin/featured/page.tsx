import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badges";
import { Alert } from "@/components/ui/alert";
import { Act, AdminForm } from "@/components/admin/act";
import { addFeaturedAction, removeFeaturedAction } from "@/app/actions/admin";

export default async function AdminFeatured({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const f = d.admin.featured;
  const rows = await db.featuredPlacement.findMany({
    orderBy: [{ type: "asc" }, { position: "asc" }],
    include: { product: { select: { slug: true, status: true, translations: { select: { locale: true, title: true } } } }, boutique: { select: { slug: true, name: true, status: true } } },
  });
  const section = (type: "PRODUCT" | "BOUTIQUE", title: string) => (
    <section className="space-y-3">
      <h2 className="font-display text-xl">{title}</h2>
      <ul className="divide-y divide-sand rounded-xl border border-sand bg-white">
        {rows.filter((r) => r.type === type).length === 0 && <li className="p-4 text-sm text-muted">{d.common.noData}</li>}
        {rows.filter((r) => r.type === type).map((r) => {
          const label = r.product ? (r.product.translations.find((t) => t.locale === locale) ?? r.product.translations[0])?.title : r.boutique?.name;
          const path = r.product ? `/products/${r.product.slug}` : `/boutiques/${r.boutique?.slug}`;
          const live = r.product ? r.product.status === "PUBLISHED" : r.boutique?.status === "APPROVED";
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <span className="w-6 text-xs text-muted tabular-nums">{r.position + 1}</span>
              <Link className="link font-medium" href={href(locale, path)} target="_blank">{label}</Link>
              <Badge tone={r.isSponsored ? "warning" : "neutral"}>{r.isSponsored ? f.sponsored : f.editorial}</Badge>
              {!live && <Badge tone="danger">{d.admin.metals.inactive}</Badge>}
              <span className="ms-auto"><Act action={removeFeaturedAction.bind(null, r.id)} label={f.remove} /></span>
            </li>
          );
        })}
      </ul>
      <AdminForm action={addFeaturedAction.bind(null, type)} submit={f.add} columns={1} fields={[{ name: "slug", label: f.slug, required: true, dir: "ltr" }]} />
    </section>
  );
  return (
    <div className="space-y-8">
      <PageHeader title={f.title} />
      <Alert tone="info">{f.paidDisabled}</Alert>
      {section("PRODUCT", f.products)}
      {section("BOUTIQUE", f.boutiques)}
    </div>
  );
}
