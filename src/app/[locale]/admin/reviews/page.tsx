import { pageLocale, sp, type PageProps } from "@/lib/page";
import Link from "next/link";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/shell";
import { Stars } from "@/components/ui/stars";
import { Badge, statusTone } from "@/components/ui/badges";
import { ReviewModeration } from "@/components/admin/moderation-forms";

export default async function AdminReviewsPage({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const q = await searchParams;
  const status = (["PUBLISHED", "HIDDEN", "PENDING"] as const).find((s) => s === sp(q.status));
  const maxRating = Number(sp(q.max)) || undefined;
  const reviews = await db.review.findMany({
    where: { ...(status ? { status } : {}), ...(maxRating ? { rating: { lte: maxRating } } : {}) },
    orderBy: { createdAt: "desc" }, take: 150,
    include: { buyer: { select: { name: true, email: true } }, boutique: { select: { name: true } }, orderItem: { select: { titleSnapshot: true } } },
  });
  return (
    <div>
      <PageHeader title={d.admin.reviews.title} />
      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        <Link className={`rounded-full px-3 py-1 ${!status && !maxRating ? "bg-charcoal text-cream" : "bg-sand"}`} href={href(locale, "/admin/reviews")}>{d.common.all}</Link>
        <Link className={`rounded-full px-3 py-1 ${status === "HIDDEN" ? "bg-charcoal text-cream" : "bg-sand"}`} href={href(locale, "/admin/reviews?status=HIDDEN")}>{d.admin.reviews.hide}</Link>
        <Link className={`rounded-full px-3 py-1 ${maxRating === 2 ? "bg-charcoal text-cream" : "bg-sand"}`} href={href(locale, "/admin/reviews?max=2")}>≤ 2 ★</Link>
      </div>
      <ul className="space-y-3">
        {reviews.map((r) => (
          <li key={r.id} className="card flex flex-wrap items-start gap-4 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Stars value={r.rating} size={14} label={`${r.rating}/5`} />
                <strong>{r.boutique.name}</strong>
                <span className="text-muted">· {r.orderItem.titleSnapshot} · {r.buyer.name} (<span dir="ltr">{r.buyer.email}</span>) · {formatDate(r.createdAt, locale)}</span>
                <Badge tone={statusTone(r.status)}>{r.status}</Badge>
              </div>
              {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
              {r.moderationNote && <p className="mt-1 text-xs text-danger">{r.moderationNote}</p>}
            </div>
            <ReviewModeration reviewId={r.id} status={r.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}
