import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { mediaUrl } from "@/server/storage";
import { LICENCE_TYPES } from "@/server/services/boutiques";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { DocumentReview, BoutiqueDecision } from "@/components/admin/verification-forms";

export default async function VerificationDetail({ params }: PageProps<{ id: string }>) {
  const { locale, dict: d, id } = await pageLocale(params);
  const b = await db.boutique.findUnique({
    where: { id },
    include: {
      owner: { select: { name: true, email: true, phone: true, createdAt: true } },
      documents: { orderBy: { createdAt: "desc" } },
      verificationReviews: { orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } },
    },
  });
  if (!b) notFound();
  const v = d.admin.verify;
  const r = d.seller.register;
  const logo = mediaUrl(b.logoKey);
  const licenceAccepted = b.documents.some((x) => LICENCE_TYPES.includes(x.type) && x.status === "ACCEPTED");
  const info: [string, string | null][] = [
    [r.legalName, b.legalName], [r.businessRegistration, b.businessRegistration], [r.taxId, b.taxIdentifier],
    [r.address, `${b.address}, ${b.city}`], [r.contactPhone, b.phone], [d.auth.email, b.email],
  ];
  return (
    <div className="space-y-8">
      <Link href={href(locale, "/admin/verifications")} className="link text-sm">← {v.title}</Link>
      <PageHeader
        title={b.name}
        intro={<><Badge tone={statusTone(b.status)}>{d.seller.status[b.status]}</Badge>{b.submittedAt && <span className="ms-2">{formatDate(b.submittedAt, locale, true)}</span>}</>}
        actions={b.status === "APPROVED" ? <Link className="btn-ghost btn-sm" href={href(locale, `/boutiques/${b.slug}`)} target="_blank">{d.common.open} ↗</Link> : undefined}
      />
      <div className="grid gap-8 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-8">
          <section className="card p-6">
            <div className="mb-4 flex items-center gap-4">
              {logo && <Image src={logo} alt="" width={56} height={56} className="h-14 w-14 rounded-full object-cover" />}
              <div><p className="font-medium">{v.owner}: {b.owner.name}</p><p className="text-sm text-muted" dir="ltr">{b.owner.email}{b.owner.phone ? ` · ${b.owner.phone}` : ""}</p></div>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {info.map(([k, val]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd>{val || "—"}</dd></div>)}
            </dl>
            {b.description && <p className="mt-4 whitespace-pre-line text-sm text-muted">{b.description}</p>}
          </section>
          <section className="card p-6">
            <h2 className="mb-4 font-display text-2xl">{v.documents}</h2>
            {b.documents.length === 0 ? <p className="text-sm text-muted">{d.common.none}</p> : (
              <ul className="divide-y divide-sand">
                {b.documents.map((doc) => (
                  <li key={doc.id} className="space-y-2 py-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="font-medium">{(r.docTypes as Record<string, string>)[doc.type]}</p>
                      <Badge tone={statusTone(doc.status)}>{(r.docStatus as Record<string, string>)[doc.status]}</Badge>
                      <a className="btn-outline btn-sm ms-auto" href={`/api/documents/${doc.id}`} target="_blank" rel="noopener">{v.viewDocument} ↗</a>
                    </div>
                    <p className="text-xs text-muted" dir="ltr">{doc.originalName} · {doc.mimeType} · {(doc.sizeBytes / 1024).toFixed(0)} KB · sha256 {doc.sha256.slice(0, 12)}… · {formatDate(doc.createdAt, locale, true)}</p>
                    {doc.reviewNotes && <p className="text-xs text-danger">{doc.reviewNotes}</p>}
                    <DocumentReview documentId={doc.id} status={doc.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="space-y-8">
          <section className="card p-6">
            <h2 className="mb-4 font-display text-2xl">{d.common.actions}</h2>
            <BoutiqueDecision boutiqueId={b.id} status={b.status} licenceAccepted={licenceAccepted} />
          </section>
          <section className="card p-6">
            <h2 className="mb-4 font-display text-2xl">{v.history}</h2>
            {b.verificationReviews.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
              <ol className="space-y-3 border-s border-sand ps-5 text-sm">
                {b.verificationReviews.map((h) => (
                  <li key={h.id}>
                    <p className="font-medium">{v.decision[h.decision]} <span className="font-normal text-muted">· {h.actor.name} · {formatDate(h.createdAt, locale, true)}</span></p>
                    {h.reason && <p className="text-muted">{h.reason}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
