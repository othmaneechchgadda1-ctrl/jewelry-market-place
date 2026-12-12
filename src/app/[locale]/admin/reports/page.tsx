import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { Act } from "@/components/admin/act";
import { moderateProductAction, resolveReportAction } from "@/app/actions/admin";

export default async function AdminReports({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const rows = await db.productReport.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 200,
    include: { product: { include: { translations: true, boutique: { select: { name: true } } } }, reporter: { select: { email: true } } },
  });
  return (
    <div>
      <PageHeader title={d.admin.nav.reports} />
      {rows.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const t = r.product.translations.find((x) => x.locale === locale) ?? r.product.translations[0];
            return (
              <li key={r.id} className="card flex flex-wrap items-start gap-4 p-4">
                <div className="min-w-0 flex-1 text-sm">
                  <p><Link className="link font-medium" href={href(locale, `/products/${r.product.slug}`)} target="_blank">{t?.title}</Link> · {r.product.boutique.name} <Badge tone={statusTone(r.status)}>{r.status}</Badge></p>
                  <p className="mt-1">{r.reason}</p>
                  <p className="text-xs text-muted">{formatDate(r.createdAt, locale, true)} · {r.reporter?.email ?? "—"}</p>
                  {r.resolution && <p className="text-xs text-muted">{r.resolution}</p>}
                </div>
                {r.status === "OPEN" && (
                  <div className="space-y-1">
                    <Act action={resolveReportAction.bind(null, r.id, "DISMISSED")} label={d.admin.dataRequests.reject} input={d.admin.disputes.resolution} inputName="resolution" />
                    <Act action={moderateProductAction.bind(null, r.productId, "REMOVE")} label={d.admin.products.remove} className="btn-danger btn-sm" input={d.admin.products.note} inputRequired confirm />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
