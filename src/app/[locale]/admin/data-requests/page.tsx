import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { Act } from "@/components/admin/act";
import { resolveDataRequestAction } from "@/app/actions/admin";

export default async function AdminDataRequests({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const r = d.admin.dataRequests;
  const rows = await db.dataRequest.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 200, include: { user: { select: { email: true, name: true } } } });
  return (
    <div>
      <PageHeader title={r.title} />
      {rows.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
        <ul className="space-y-3">
          {rows.map((x) => (
            <li key={x.id} className="card flex flex-wrap items-start gap-4 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.types[x.type]} <Badge tone={statusTone(x.status)}>{x.status}</Badge></p>
                <p className="text-xs text-muted"><span dir="ltr">{x.user.email}</span> · {x.user.name} · {formatDate(x.createdAt, locale, true)}</p>
                {x.note && <p className="mt-1">{x.note}</p>}
                {x.resolvedAt && <p className="text-xs text-muted">{formatDate(x.resolvedAt, locale, true)}</p>}
              </div>
              {x.status === "OPEN" && (
                <div className="space-y-1">
                  <Act action={resolveDataRequestAction.bind(null, x.id, "COMPLETED")} label={r.complete} input={r.noteHint} className="btn-primary btn-sm" />
                  <Act action={resolveDataRequestAction.bind(null, x.id, "REJECTED")} label={r.reject} input={r.noteHint} inputRequired />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
