import Image from "next/image";
import { formatDate, getDictionary, type Locale } from "@/i18n";
import { Stars } from "@/components/ui/stars";
import type { publicReviews } from "@/server/queries/reviews";

export function ReviewsList({ reviews, locale }: { reviews: Awaited<ReturnType<typeof publicReviews>>; locale: Locale }) {
  const d = getDictionary(locale);
  if (!reviews.length) return <p className="text-sm text-muted">{d.product.noReviews}</p>;
  return (
    <ul className="divide-y divide-sand">
      {reviews.map((r) => (
        <li key={r.id} className="py-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Stars value={r.rating} size={14} />
            <span className="font-medium">{r.author}</span>
            {r.isVerifiedPurchase && <span className="rounded-full bg-success/10 px-2 py-0.5 text-[11px] text-success">✓ {d.review.verifiedPurchase}</span>}
            <span className="text-xs text-muted">{formatDate(r.createdAt, locale)}</span>
          </div>
          {r.comment && <p className="mt-2 whitespace-pre-line text-sm text-ink">{r.comment}</p>}
          {r.photos.length > 0 && (
            <div className="mt-3 flex gap-2">
              {r.photos.map((u) => <div key={u} className="relative h-20 w-20 overflow-hidden rounded-lg"><Image src={u} alt="" fill sizes="80px" className="object-cover" /></div>)}
            </div>
          )}
          {r.sellerResponse && (
            <div className="mt-3 rounded-xl bg-sand/60 p-3 text-sm">
              <p className="text-xs font-medium text-muted">{d.boutique.sellerResponse}</p>
              <p className="mt-1 whitespace-pre-line">{r.sellerResponse}</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
