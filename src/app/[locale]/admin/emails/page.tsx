import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate } from "@/i18n";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { Alert } from "@/components/ui/alert";

export default async function AdminEmails({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const e = d.admin.emails;
  const rows = await db.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="space-y-4">
      <PageHeader title={e.title} />
      {env().EMAIL_PROVIDER === "log" && <Alert tone="warning">{e.devNote}</Alert>}
      {rows.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
        <ul className="space-y-2">
          {rows.map((x) => (
            <li key={x.id}>
              <details className="card">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4 text-sm">
                  <span className="text-xs text-muted">{formatDate(x.createdAt, locale, true)}</span>
                  <span dir="ltr">{x.to}</span>
                  <strong className="min-w-0 flex-1 truncate">{x.subject}</strong>
                  <Badge tone={statusTone(x.status)}>{x.status}</Badge>
                  <span className="text-xs text-muted">{x.provider}</span>
                </summary>
                <div className="border-t border-sand p-4">
                  {x.error && <Alert tone="error" className="mb-3">{x.error}</Alert>}
                  <pre className="whitespace-pre-wrap break-words font-sans text-sm">{x.body}</pre>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
