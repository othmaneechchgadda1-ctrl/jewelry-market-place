import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { PageHeader } from "@/components/dashboard/shell";

export default async function MessagesPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { user, boutique } = await requireSeller(locale);
  const where = { boutiqueId: boutique.id };
  const convs = await db.conversation.findMany({
    where, orderBy: { updatedAt: "desc" }, take: 100,
    include: { boutique: { select: { name: true } }, buyer: { select: { name: true } }, messages: { orderBy: { createdAt: "desc" }, take: 1 }, _count: { select: { messages: { where: { readAt: null, senderId: { not: user.id } } } } } },
  });
  return (
    <div>
      <PageHeader title={d.account.messages} />
      {convs.length === 0 ? <p className="text-sm text-muted">{d.account.noMessages}</p> : (
        <ul className="card divide-y divide-sand">
          {convs.map((c) => (
            <li key={c.id}>
              <Link href={href(locale, `/seller/messages/${c.id}`)} className="flex items-center gap-4 p-4 hover:bg-cream/50">
                <div className="min-w-0 flex-1">
                  <p className={`truncate ${c._count.messages ? "font-semibold" : ""}`}>{c.subject}</p>
                  <p className="truncate text-sm text-muted">{c.buyer.name} · {c.messages[0]?.body.slice(0, 90)}</p>
                </div>
                {c._count.messages > 0 && <span className="rounded-full bg-champagne px-2 text-xs font-semibold text-charcoal">{c._count.messages}</span>}
                <span className="shrink-0 text-xs text-muted">{formatDate(c.updatedAt, locale)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
