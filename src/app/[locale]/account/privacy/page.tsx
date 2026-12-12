import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate } from "@/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { ActionButton, RequestForm } from "@/components/account/forms";
import { requestDataAction, clearSearchHistoryAction } from "@/app/actions/account";

export default async function PrivacyPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale);
  const a = d.account;
  const [requests, history] = await Promise.all([
    db.dataRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    db.searchHistory.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return (
    <div className="space-y-8">
      <PageHeader title={a.privacy} intro={a.dataExplain} />
      <section className="card space-y-4 p-6">
        <a className="btn-primary" href="/api/account/export" download>{a.downloadData}</a>
        <div className="grid gap-6 border-t border-sand pt-4 md:grid-cols-2">
          <div><h3 className="mb-2 text-sm font-semibold">{a.dataAccess}</h3><RequestForm action={requestDataAction.bind(null, "ACCESS")} label={a.dataAccess} /></div>
          <div><h3 className="mb-2 text-sm font-semibold">{a.dataDeletion}</h3><RequestForm action={requestDataAction.bind(null, "DELETION")} label={a.dataDeletion} withNote danger /></div>
        </div>
        {requests.length > 0 && (
          <ul className="space-y-1 border-t border-sand pt-4 text-sm">
            {requests.map((r) => <li key={r.id} className="flex items-center gap-2">{r.type === "ACCESS" ? a.dataAccess : a.dataDeletion} · {formatDate(r.createdAt, locale)} <Badge tone={statusTone(r.status)}>{d.orders.requestStatus[r.status]}</Badge></li>)}
          </ul>
        )}
      </section>
      <section className="card p-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl">{a.searchHistory}</h2>
          {history.length > 0 && <ActionButton action={clearSearchHistoryAction} label={a.clearSearchHistory} className="btn-outline btn-sm" />}
        </div>
        {history.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
          <ul className="flex flex-wrap gap-2">{history.map((h) => <li key={h.id} className="rounded-full bg-sand px-3 py-1 text-xs">{h.query}</li>)}</ul>
        )}
      </section>
    </div>
  );
}
