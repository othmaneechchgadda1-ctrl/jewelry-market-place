import { pageLocale, type PageProps } from "@/lib/page";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { getBoutiqueCardsByIds } from "@/server/queries/boutiques";
import { PageHeader } from "@/components/dashboard/shell";
import { BoutiqueCard } from "@/components/boutique/boutique-card";

export default async function FollowingPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale);
  const follows = await db.boutiqueFollower.findMany({ where: { userId: user.id }, select: { boutiqueId: true } });
  const cards = await getBoutiqueCardsByIds(follows.map((f) => f.boutiqueId));
  return (
    <div>
      <PageHeader title={d.account.following} />
      {cards.length === 0 ? <p className="text-sm text-muted">{d.account.noFollowing}</p> : (
        <div className="grid gap-4 sm:grid-cols-2">{cards.map((b) => <BoutiqueCard key={b.id} b={b} locale={locale} />)}</div>
      )}
    </div>
  );
}
