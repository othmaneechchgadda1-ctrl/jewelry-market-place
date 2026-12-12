import { pageLocale, type PageProps } from "@/lib/page";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badges";
import { Alert } from "@/components/ui/alert";
import { Act, AdminForm } from "@/components/admin/act";
import { createMetalAction, createStoneAction, toggleMetalAction, toggleStoneAction } from "@/app/actions/admin";

export default async function AdminMetals({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const m = d.admin.metals;
  const [metals, stones] = await Promise.all([
    db.metal.findMany({ orderBy: [{ position: "asc" }, { code: "asc" }], include: { translations: true, _count: { select: { products: true } } } }),
    db.stoneType.findMany({ orderBy: { code: "asc" }, include: { translations: true, _count: { select: { stones: true } } } }),
  ]);
  const tr = (ts: { locale: string; name: string }[], fallback: string) => ts.find((t) => t.locale === locale)?.name ?? fallback;
  const names = [
    { name: "nameFr", label: d.admin.categories.nameFr, required: true },
    { name: "nameEn", label: d.admin.categories.nameEn, required: true },
    { name: "nameAr", label: d.admin.categories.nameAr, required: true, dir: "rtl" as const },
  ];
  return (
    <div className="space-y-8">
      <PageHeader title={m.title} />
      <Alert tone="info">{m.goldLocked}</Alert>
      <section className="space-y-3">
        <ul className="divide-y divide-sand rounded-xl border border-sand bg-white">
          {metals.map((x) => {
            const lockedGold = x.isGold && x.code !== "GOLD_18K";
            return (
              <li key={x.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <strong>{tr(x.translations, x.code)}</strong>
                <span className="text-xs text-muted" dir="ltr">{x.code}{x.purity ? ` · ${x.purity}` : ""}</span>
                {x.isGold && <Badge tone="gold">{m.isGold}</Badge>}
                {!x.isActive && <Badge tone="danger">{m.inactive}</Badge>}
                <span className="text-xs text-muted">{x._count.products} {d.seller.nav.products.toLowerCase()}</span>
                <span className="ms-auto">
                  {!(lockedGold && !x.isActive) && <Act action={toggleMetalAction.bind(null, x.id)} label={x.isActive ? m.disable : m.enable} confirm={x.isActive} />}
                </span>
              </li>
            );
          })}
        </ul>
        <details className="card">
          <summary className="cursor-pointer p-4 font-medium">{m.add}</summary>
          <div className="border-t border-sand p-4">
            <AdminForm action={createMetalAction} submit={m.add} columns={3} fields={[
              { name: "code", label: m.code, required: true, dir: "ltr", hint: m.platedHint },
              { name: "purity", label: m.purity, dir: "ltr" },
              ...names,
            ]} />
          </div>
        </details>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-xl">{m.stones}</h2>
        <ul className="divide-y divide-sand rounded-xl border border-sand bg-white">
          {stones.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <strong>{tr(x.translations, x.code)}</strong>
              <span className="text-xs text-muted" dir="ltr">{x.code}</span>
              {!x.isActive && <Badge tone="danger">{m.inactive}</Badge>}
              <span className="text-xs text-muted">{x._count.stones}</span>
              <span className="ms-auto"><Act action={toggleStoneAction.bind(null, x.id)} label={x.isActive ? m.disable : m.enable} /></span>
            </li>
          ))}
        </ul>
        <details className="card">
          <summary className="cursor-pointer p-4 font-medium">{m.addStone}</summary>
          <div className="border-t border-sand p-4"><AdminForm action={createStoneAction} submit={m.addStone} columns={2} fields={[{ name: "code", label: m.code, required: true, dir: "ltr" }, ...names]} /></div>
        </details>
      </section>
    </div>
  );
}
