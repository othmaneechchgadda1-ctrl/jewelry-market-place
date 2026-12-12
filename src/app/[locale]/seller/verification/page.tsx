import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { DocumentsManager } from "@/components/seller/onboarding";
import { uploadDocumentAction, deleteDocumentAction } from "@/app/actions/seller";

export default async function VerificationPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const r = d.seller.register;
  const [docs, history] = await Promise.all([
    db.verificationDocument.findMany({ where: { boutiqueId: boutique.id }, orderBy: { createdAt: "desc" } }),
    db.verificationReview.findMany({ where: { boutiqueId: boutique.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const canResubmit = ["DRAFT", "INFO_REQUESTED", "REJECTED"].includes(boutique.status);
  return (
    <div className="space-y-8">
      <PageHeader
        title={d.seller.nav.verification}
        intro={<Badge tone={statusTone(boutique.status)}>{d.seller.status[boutique.status]}</Badge>}
        actions={canResubmit ? <Link className="btn-gold btn-sm" href={href(locale, "/sell")}>{r.resubmit}</Link> : <Link className="btn-outline btn-sm" href={href(locale, "/sell")}>{r.step2}</Link>}
      />
      <section className="card p-6">
        <h2 className="mb-4 font-display text-2xl">{r.step3}</h2>
        <DocumentsManager
          docs={docs.map((x) => ({ id: x.id, type: x.type, originalName: x.originalName, status: x.status, reviewNotes: x.reviewNotes, createdAt: x.createdAt.toISOString(), sizeBytes: x.sizeBytes }))}
          uploadAction={uploadDocumentAction}
          deleteAction={deleteDocumentAction}
          editable={boutique.status !== "SUSPENDED"}
        />
      </section>
      <section className="card p-6">
        <h2 className="mb-4 font-display text-2xl">{r.history}</h2>
        {history.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
          <ol className="space-y-3 border-s border-sand ps-5 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                <p className="font-medium">{d.admin.verify.decision[h.decision]} <span className="font-normal text-muted">· {formatDate(h.createdAt, locale, true)}</span></p>
                {h.reason && <p className="mt-0.5 text-muted">{r.adminNote}: {h.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
