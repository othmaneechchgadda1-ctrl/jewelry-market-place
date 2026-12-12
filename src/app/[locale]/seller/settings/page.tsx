import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, formatNumber, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { googlePlacesConfigured } from "@/server/integrations/google-places";
import { PageHeader } from "@/components/dashboard/shell";
import { BoutiqueSettingsForm, GooglePlaceForm } from "@/components/seller/settings-forms";
import { saveSettingsAction, saveGooglePlaceAction, syncGoogleAction } from "@/app/actions/seller";

export default async function SellerSettingsPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const s = d.seller.settings;
  const g = await db.googleRating.findUnique({ where: { boutiqueId: boutique.id } });
  const status = g
    ? g.lastError
      ? g.lastError === "not_configured" ? null : fmt(s.googleError, { error: g.lastError })
      : g.lastSyncedAt ? `${fmt(s.googleLastSync, { date: formatDate(g.lastSyncedAt, locale, true) })}${g.rating ? ` · ${formatNumber(Number(g.rating), locale, 1)} ★ (${g.reviewCount ?? 0})` : ""}` : null
    : null;
  return (
    <div className="space-y-8">
      <PageHeader title={s.title} actions={<Link className="btn-outline btn-sm" href={href(locale, "/sell")}>{d.seller.register.step2}</Link>} />
      <section className="card p-6">
        <BoutiqueSettingsForm
          action={saveSettingsAction}
          v={{ deliveryFee: boutique.deliveryFee.toFixed(2), freeDeliveryThreshold: boutique.freeDeliveryThreshold?.toFixed(2) ?? "", codEnabled: boutique.codEnabled, priceRounding: boutique.priceRounding }}
        />
      </section>
      <section className="card p-6">
        <h2 className="mb-4 font-display text-2xl">{s.google}</h2>
        <GooglePlaceForm save={saveGooglePlaceAction} sync={syncGoogleAction} placeId={g?.placeId ?? ""} configured={googlePlacesConfigured()} status={status} />
      </section>
    </div>
  );
}
