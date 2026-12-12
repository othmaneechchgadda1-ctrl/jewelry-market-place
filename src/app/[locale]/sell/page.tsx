import Link from "next/link";
import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { alternates } from "@/lib/seo";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/server/auth/session";
import { LICENCE_TYPES } from "@/server/services/boutiques";
import { BoutiqueProfileForm, DocumentsManager, SubmitApplication } from "@/components/seller/onboarding";
import { saveBoutiqueProfileAction, uploadDocumentAction, deleteDocumentAction, submitVerificationAction } from "@/app/actions/seller";
import { Badge, statusTone } from "@/components/ui/badges";
import { Alert } from "@/components/ui/alert";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, dict: d } = await pageLocale(params);
  return { title: d.seller.register.title, description: d.seller.register.intro, alternates: alternates(locale, "/sell") };
}

function Step({ n, label, active, done }: { n: number; label: string; active?: boolean; done?: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ${done ? "bg-champagne text-charcoal" : active ? "bg-charcoal text-cream" : "bg-sand text-muted"}`}>{done ? "✓" : n}</span>
      <span className={`text-sm ${active ? "font-medium" : "text-muted"}`}>{label}</span>
    </li>
  );
}

export default async function SellPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const r = d.seller.register;
  const user = await getCurrentUser();

  if (!user) {
    const next = encodeURIComponent(href(locale, "/sell"));
    return (
      <div className="container-page grid gap-10 py-16 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="eyebrow">{d.footer.sellerRegistration}</p>
          <h1 className="mt-3 font-display text-5xl">{r.title}</h1>
          <p className="mt-4 max-w-lg text-muted">{r.intro}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="btn-primary" href={href(locale, `/auth/sign-up?next=${next}`)}>{d.auth.signUp}</Link>
            <Link className="btn-outline" href={href(locale, `/auth/sign-in?next=${next}`)}>{d.auth.signIn}</Link>
          </div>
        </div>
        <ol className="card space-y-5 p-8">
          {[r.step1, r.step2, r.step3, r.step4].map((s, i) => <Step key={s} n={i + 1} label={s} active={i === 0} />)}
          <li className="border-t border-sand pt-5 text-sm text-muted">{d.home.trustVerificationBody}</li>
        </ol>
      </div>
    );
  }

  if (user.role === "ADMIN") {
    return <div className="container-page py-16"><Alert tone="warning">{d.errors.forbidden}</Alert></div>;
  }

  const boutique = await db.boutique.findUnique({
    where: { ownerId: user.id },
    include: { documents: { orderBy: { createdAt: "desc" } }, verificationReviews: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  const editableDocs = !boutique || ["DRAFT", "INFO_REQUESTED", "REJECTED", "PENDING_VERIFICATION", "APPROVED"].includes(boutique.status);
  const usable = boutique?.documents.filter((x) => x.status !== "REJECTED") ?? [];
  const missing = [
    ...(usable.some((x) => LICENCE_TYPES.includes(x.type)) ? [] : [r.missingLicence]),
    ...(usable.some((x) => x.type === "IDENTITY_DOCUMENT") ? [] : [r.missingIdentity]),
  ];
  const canSubmit = !!boutique && ["DRAFT", "INFO_REQUESTED", "REJECTED"].includes(boutique.status);
  const lastNote = boutique?.verificationReviews[0]?.reason;
  const stepDone = { profile: !!boutique, docs: !!boutique && missing.length === 0, submit: !!boutique && !canSubmit };

  return (
    <div className="container-page py-12">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">{d.footer.sellerRegistration}</p>
          <h1 className="mt-2 font-display text-5xl">{boutique ? boutique.name : r.startTitle}</h1>
          <p className="mt-3 max-w-2xl text-sm text-muted">{r.intro}</p>
        </div>
        {boutique && (
          <div className="flex items-center gap-3">
            <Badge tone={statusTone(boutique.status)}>{d.seller.status[boutique.status]}</Badge>
            <Link className="btn-outline btn-sm" href={href(locale, "/seller")}>{d.nav.sellerSpace}</Link>
          </div>
        )}
      </div>

      <ol className="mb-10 flex flex-wrap gap-6">
        <Step n={1} label={r.step1} done />
        <Step n={2} label={r.step2} active={!stepDone.profile} done={stepDone.profile} />
        <Step n={3} label={r.step3} active={stepDone.profile && !stepDone.docs} done={stepDone.docs} />
        <Step n={4} label={r.step4} active={stepDone.docs && !stepDone.submit} done={stepDone.submit} />
      </ol>

      {boutique?.status === "INFO_REQUESTED" || boutique?.status === "REJECTED" ? (
        <Alert tone="warning" className="mb-8"><strong>{d.seller.status[boutique.status]}.</strong> {lastNote && <>{r.adminNote}: {lastNote}</>}</Alert>
      ) : null}
      {boutique?.status === "PENDING_VERIFICATION" && <Alert tone="info" className="mb-8">{r.submitted}</Alert>}
      {boutique?.status === "SUSPENDED" && <Alert tone="danger" className="mb-8">{d.seller.status.SUSPENDED}. {boutique.suspendedReason}</Alert>}

      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <section className="card p-6 sm:p-8">
          <h2 className="mb-6 font-display text-2xl">2. {r.step2}</h2>
          {boutique?.status === "SUSPENDED" ? <p className="text-sm text-muted">{d.errors.forbidden}</p> : (
            <BoutiqueProfileForm action={saveBoutiqueProfileAction.bind(null, locale)} defaults={boutique ? { name: boutique.name, address: boutique.address, city: boutique.city, phone: boutique.phone, email: boutique.email, description: boutique.description, legalName: boutique.legalName, businessRegistration: boutique.businessRegistration, taxIdentifier: boutique.taxIdentifier } : undefined} submitLabel={boutique ? d.common.save : r.continue} />
          )}
        </section>
        <div className="space-y-8">
          <section className={`card p-6 sm:p-8 ${boutique ? "" : "pointer-events-none opacity-50"}`} aria-disabled={!boutique}>
            <h2 className="mb-4 font-display text-2xl">3. {r.step3}</h2>
            {boutique ? (
              <DocumentsManager
                docs={boutique.documents.map((x) => ({ id: x.id, type: x.type, originalName: x.originalName, status: x.status, reviewNotes: x.reviewNotes, createdAt: x.createdAt.toISOString(), sizeBytes: x.sizeBytes }))}
                uploadAction={uploadDocumentAction}
                deleteAction={deleteDocumentAction}
                editable={editableDocs}
              />
            ) : <p className="text-sm text-muted">{r.documentsIntro}</p>}
          </section>
          <section className={`card p-6 sm:p-8 ${canSubmit ? "" : "opacity-60"}`}>
            <h2 className="mb-4 font-display text-2xl">4. {r.step4}</h2>
            {canSubmit ? <SubmitApplication action={submitVerificationAction} canSubmit={missing.length === 0} missing={missing} /> : (
              <p className="text-sm text-muted">{boutique ? d.seller.status[boutique.status] : r.missingLicence}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
