import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { db } from "@/lib/db";
import { getSettings } from "@/server/settings";
import { PageHeader, StatCard } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badges";
import { Act, AdminForm } from "@/components/admin/act";
import { saveCommissionRuleAction, toggleCommissionRuleAction } from "@/app/actions/admin";

export default async function AdminCommissions({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const c = d.admin.commissions;
  const [settings, rules, boutiques, categories] = await Promise.all([
    getSettings(),
    db.commissionRule.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }], include: { boutique: { select: { name: true } }, category: { include: { translations: true } } } }),
    db.boutique.findMany({ where: { status: "APPROVED" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.category.findMany({ orderBy: { position: "asc" }, include: { translations: true } }),
  ]);
  const catName = (x: { slug: string; translations: { locale: string; name: string }[] }) => x.translations.find((t) => t.locale === locale)?.name ?? x.slug;
  return (
    <div className="space-y-6">
      <PageHeader title={c.title} intro={c.priority} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={c.default} value={`${settings.defaultCommissionPercent} %`} hint={<Link className="link" href={href(locale, "/admin/settings")}>{c.defaultHint}</Link>} />
      </div>
      <ul className="divide-y divide-sand rounded-xl border border-sand bg-white">
        {rules.length === 0 && <li className="p-4 text-sm text-muted">{d.common.noData}</li>}
        {rules.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <strong>{r.name}</strong>
            <span className="tabular-nums">{r.ratePercent.toString()} %</span>
            <span className="text-xs text-muted">{c.scope}: {[r.boutique?.name, r.category ? catName(r.category) : null].filter(Boolean).join(" · ") || c.global}</span>
            {!r.isActive && <Badge tone="danger">{d.admin.metals.inactive}</Badge>}
            <span className="ms-auto"><Act action={toggleCommissionRuleAction.bind(null, r.id)} label={r.isActive ? c.disable : c.enable} /></span>
          </li>
        ))}
      </ul>
      <section className="card p-6">
        <h2 className="mb-4 font-display text-xl">{c.add}</h2>
        <AdminForm action={saveCommissionRuleAction} submit={c.add} columns={2} fields={[
          { name: "name", label: c.name, required: true },
          { name: "rate", label: c.rate, required: true, dir: "ltr" },
          { name: "boutiqueId", label: c.boutique, type: "select", options: [{ value: "", label: c.any }, ...boutiques.map((b) => ({ value: b.id, label: b.name }))] },
          { name: "categoryId", label: c.category, type: "select", options: [{ value: "", label: c.any }, ...categories.map((x) => ({ value: x.id, label: catName(x) }))] },
        ]} />
      </section>
    </div>
  );
}
