import { pageLocale, type PageProps } from "@/lib/page";
import { fmt } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { getFlatCategories, getMetals } from "@/server/queries/catalog";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badges";
import { RuleEditor } from "@/components/seller/rule-editor";
import { savePricingRuleAction, deletePricingRuleAction } from "@/app/actions/seller";
import type { MarginConfig } from "@/components/seller/margin-types";

export default async function PricingRulesPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const p = d.seller.pricingRules;
  const [rules, cats, metals] = await Promise.all([
    db.pricingRule.findMany({ where: { boutiqueId: boutique.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], include: { _count: { select: { products: true } } } }),
    getFlatCategories(locale),
    getMetals(locale),
  ]);
  const unassigned = await db.product.count({ where: { boutiqueId: boutique.id, marginSource: "RULE", pricingRuleId: null } });
  const categories = cats.map((c) => ({ id: c.id, name: c.name }));
  // Metal conditions match on the metal code (stable across environments).
  const metalOpts = metals.map((m) => ({ id: m.code, name: m.name }));
  return (
    <div className="space-y-6">
      <PageHeader title={p.title} intro={p.intro} />
      {rules.length === 0 && <p className="text-sm text-muted">{p.empty}</p>}
      {rules.map((r) => (
        <details key={r.id} className="card group p-0" open={rules.length === 1}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-5">
            <span className="font-display text-xl">{r.name}</span>
            <Badge tone="gold">{d.seller.margin[r.method]}</Badge>
            {r.isDefault && <Badge tone="dark">{p.default}</Badge>}
            {!r.isActive && <Badge tone="danger">{d.common.no} · {p.active}</Badge>}
            <span className="ms-auto text-sm text-muted">{fmt(p.productsUsing, { count: r._count.products + (r.isDefault ? unassigned : 0) })}</span>
          </summary>
          <div className="border-t border-sand p-5">
            <RuleEditor
              initial={{ id: r.id, name: r.name, isDefault: r.isDefault, isActive: r.isActive, config: r.config as unknown as MarginConfig }}
              save={savePricingRuleAction} remove={deletePricingRuleAction} categories={categories} metals={metalOpts}
            />
          </div>
        </details>
      ))}
      <section className="card p-6">
        <h2 className="mb-4 font-display text-2xl">{p.new}</h2>
        <RuleEditor save={savePricingRuleAction} categories={categories} metals={metalOpts} />
      </section>
    </div>
  );
}
