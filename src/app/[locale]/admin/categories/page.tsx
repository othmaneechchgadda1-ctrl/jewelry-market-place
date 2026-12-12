import { pageLocale, type PageProps } from "@/lib/page";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badges";
import { AdminForm } from "@/components/admin/act";
import { saveCategoryAction } from "@/app/actions/admin";

export default async function AdminCategories({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const c = d.admin.categories;
  const cats = await db.category.findMany({ orderBy: [{ parentId: { sort: "asc", nulls: "first" } }, { position: "asc" }], include: { translations: true, _count: { select: { products: true } } } });
  const name = (x: (typeof cats)[number], l: string) => x.translations.find((t) => t.locale === l)?.name ?? x.slug;
  const roots = cats.filter((x) => !x.parentId);
  const ordered = roots.flatMap((r) => [r, ...cats.filter((x) => x.parentId === r.id)]);
  const parentOptions = [{ value: "", label: "—" }, ...roots.map((r) => ({ value: r.id, label: name(r, locale) }))];
  const fieldsFor = (x?: (typeof cats)[number]) => [
    { name: "nameFr", label: c.nameFr, defaultValue: x ? name(x, "fr") : "", required: true },
    { name: "nameEn", label: c.nameEn, defaultValue: x ? name(x, "en") : "", required: true },
    { name: "nameAr", label: c.nameAr, defaultValue: x ? name(x, "ar") : "", required: true, dir: "rtl" as const },
    { name: "slugFr", label: c.slugFr, defaultValue: x?.translations.find((t) => t.locale === "fr")?.slug ?? "", dir: "ltr" as const },
    { name: "parentId", label: c.parent, type: "select" as const, options: parentOptions.filter((o) => o.value !== x?.id), defaultValue: x?.parentId ?? "" },
    { name: "position", label: c.position, type: "number" as const, defaultValue: String(x?.position ?? 0) },
    { name: "image", label: "Image", type: "file" as const },
    { name: "isActive", label: c.active, type: "checkbox" as const, defaultChecked: x ? x.isActive : true },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title={c.title} />
      <section className="card p-6"><h2 className="mb-4 font-display text-xl">{c.add}</h2><AdminForm action={saveCategoryAction.bind(null, null)} fields={fieldsFor()} submit={c.add} columns={3} /></section>
      <ul className="space-y-2">
        {ordered.map((x) => (
          <li key={x.id} className={x.parentId ? "ms-8" : ""}>
            <details className="card">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4 text-sm">
                <strong>{name(x, locale)}</strong><span className="text-xs text-muted" dir="ltr">/{x.translations.find((t) => t.locale === "fr")?.slug} · /{x.slug}</span>
                <span className="text-xs text-muted">{x._count.products} {d.seller.nav.products.toLowerCase()}</span>
                {!x.isActive && <Badge tone="danger">{c.active}: {d.common.no}</Badge>}
              </summary>
              <div className="border-t border-sand p-4"><AdminForm action={saveCategoryAction.bind(null, x.id)} fields={fieldsFor(x)} submit={d.common.save} columns={3} /></div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
