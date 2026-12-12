import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, formatNumber } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { PageHeader, StatCard } from "@/components/dashboard/shell";
import { Stars } from "@/components/ui/stars";
import { Badge } from "@/components/ui/badges";
import { ReviewResponseForm } from "@/components/seller/review-response";

export default async function SellerReviewsPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const [reviews, google] = await Promise.all([
    db.review.findMany({ where: { boutiqueId: boutique.id }, orderBy: { createdAt: "desc" }, take: 100, include: { buyer: { select: { name: true } }, orderItem: { select: { titleSnapshot: true } } } }),
    db.googleRating.findUnique({ where: { boutiqueId: boutique.id } }),
  ]);
  const short = (n: string) => { const [f, l] = n.split(" "); return `${f}${l ? ` ${l[0]}.` : ""}`; };
  return (
    <div className="space-y-6">
      <PageHeader title={d.seller.reviews.title} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={d.seller.overview.rating} value={boutique.marketplaceRating ? `${formatNumber(Number(boutique.marketplaceRating), locale, 2)} ★` : "—"} hint={`${boutique.marketplaceReviewCount}`} />
        <StatCard label="Google" value={google?.rating ? `${formatNumber(Number(google.rating), locale, 1)} ★` : "—"} hint={google?.reviewCount ? String(google.reviewCount) : d.rating.onlyMarketplace} />
        <StatCard label={d.rating.sources} value={boutique.combinedRating ? `${formatNumber(Number(boutique.combinedRating), locale, 2)} ★` : "—"} />
      </div>
      {reviews.length === 0 ? <p className="text-sm text-muted">{d.seller.reviews.empty}</p> : (
        <ul className="space-y-4">
          {reviews.map((r) => (
            <li key={r.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-3">
                <Stars value={r.rating} label={`${r.rating}/5`} />
                <span className="font-medium">{short(r.buyer.name)}</span>
                <span className="text-xs text-muted">{formatDate(r.createdAt, locale)} · {r.orderItem.titleSnapshot}</span>
                {r.status !== "PUBLISHED" && <Badge tone="danger">{r.status}</Badge>}
              </div>
              {r.comment && <p className="mt-2 text-sm">{r.comment}</p>}
              <ReviewResponseForm reviewId={r.id} current={r.sellerResponse} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
