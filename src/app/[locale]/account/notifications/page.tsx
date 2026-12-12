import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate } from "@/i18n";
import { localizeLink } from "@/i18n/config";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { renderNotification } from "@/server/notifications";
import { PageHeader } from "@/components/dashboard/shell";
import { ActionButton } from "@/components/account/forms";
import { markNotificationsReadAction } from "@/app/actions/account";

export default async function NotificationsPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale);
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const unread = items.some((n) => !n.readAt);
  return (
    <div>
      <PageHeader title={d.account.notifications} actions={unread ? <ActionButton action={markNotificationsReadAction.bind(null, undefined)} label={d.account.markAllRead} className="btn-outline btn-sm" /> : undefined} />
      {items.length === 0 ? <p className="text-sm text-muted">{d.account.noNotifications}</p> : (
        <ul className="card divide-y divide-sand">
          {items.map((n) => {
            const text = renderNotification(locale, n.type, n.data as Record<string, unknown>);
            return (
              <li key={n.id} className={`flex items-start gap-3 p-4 ${n.readAt ? "" : "bg-champagne-light/30"}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-champagne"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  {n.link ? <Link className="hover:underline" href={localizeLink(n.link, locale)}>{text}</Link> : <p>{text}</p>}
                  <p className="text-xs text-muted">{formatDate(n.createdAt, locale, true)}</p>
                </div>
                {!n.readAt && <ActionButton action={markNotificationsReadAction.bind(null, n.id)} label="✓" className="btn-ghost btn-sm" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
