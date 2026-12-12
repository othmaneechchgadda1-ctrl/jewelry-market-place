import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";

const PAGE = 50;

export default async function AdminAudit({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const a = d.admin.audit;
  const raw = await searchParams;
  const sp = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const action = (sp.action ?? "").trim().slice(0, 60);
  const entity = (sp.entity ?? "").trim().slice(0, 60);
  const page = Math.max(0, Number.parseInt(sp.page ?? "0", 10) || 0);
  const where = { ...(action ? { action: { contains: action } } : {}), ...(entity ? { entityType: entity } : {}) };
  const [rows, total, entities] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: page * PAGE, take: PAGE, include: { actor: { select: { email: true } } } }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["entityType"], select: { entityType: true }, orderBy: { entityType: "asc" } }),
  ]);
  const qs = (p: number) => href(locale, `/admin/audit?${new URLSearchParams({ ...(action ? { action } : {}), ...(entity ? { entity } : {}), page: String(p) })}`);
  return (
    <div className="space-y-4">
      <PageHeader title={a.title} />
      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="text-sm">{a.filterAction}<input name="action" defaultValue={action} className="input mt-1 block w-52" dir="ltr" /></label>
        <label className="text-sm">{a.filterEntity}
          <select name="entity" defaultValue={entity} className="input mt-1 block w-52">
            <option value="">—</option>
            {entities.map((e) => <option key={e.entityType} value={e.entityType}>{e.entityType}</option>)}
          </select>
        </label>
        <button className="btn-outline btn-sm">{d.common.apply}</button>
        <span className="ms-auto text-xs text-muted tabular-nums">{total}</span>
      </form>
      <div className="overflow-x-auto rounded-xl border border-sand bg-white">
        <table className="w-full text-sm">
          <thead className="bg-cream text-start text-xs text-muted"><tr>
            <th className="p-3 text-start">{d.common.date}</th><th className="p-3 text-start">{a.actor}</th><th className="p-3 text-start">{a.action}</th><th className="p-3 text-start">{a.entity}</th><th className="p-3 text-start">{a.details}</th><th className="p-3 text-start">{a.ip}</th>
          </tr></thead>
          <tbody className="divide-y divide-sand">
            {rows.length === 0 && <tr><td colSpan={6} className="p-4 text-muted">{d.common.noData}</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="whitespace-nowrap p-3 text-xs">{formatDate(r.createdAt, locale, true)}</td>
                <td className="p-3 text-xs" dir="ltr">{r.actor?.email ?? "system"}</td>
                <td className="p-3 font-mono text-xs" dir="ltr">{r.action}</td>
                <td className="p-3 text-xs" dir="ltr">{r.entityType}{r.entityId ? ` · ${r.entityId.slice(-8)}` : ""}</td>
                <td className="max-w-xs p-3 font-mono text-[11px] text-muted" dir="ltr"><span className="line-clamp-3 break-all">{r.metadata ? JSON.stringify(r.metadata) : ""}</span></td>
                <td className="p-3 text-xs" dir="ltr">{r.ip ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between text-sm">
        {page > 0 ? <Link className="link" href={qs(page - 1)}>{a.newer}</Link> : <span />}
        {(page + 1) * PAGE < total && <Link className="link" href={qs(page + 1)}>{a.older}</Link>}
      </div>
    </div>
  );
}
