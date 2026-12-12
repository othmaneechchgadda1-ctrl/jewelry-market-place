import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { ProfileForm, PasswordForm } from "@/components/account/forms";
import { updateProfileAction, changePasswordAction } from "@/app/actions/account";
import { Alert } from "@/components/ui/alert";

export default async function AccountPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale);
  const [full, orders] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { phone: true } }),
    db.order.findMany({ where: { buyerId: user.id }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);
  return (
    <div className="space-y-8">
      <PageHeader title={fmt(d.account.welcome, { name: user.name.split(" ")[0] })} />
      {!user.emailVerifiedAt && <Alert tone="warning">{d.auth.verifyBanner} <Link className="link" href={href(locale, "/auth/verify")}>{d.auth.resend}</Link></Alert>}
      {orders.length > 0 && (
        <section className="card p-6">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-2xl">{d.account.recentOrders}</h2><Link className="link text-sm" href={href(locale, "/account/orders")}>{d.common.viewAll}</Link></div>
          <ul className="divide-y divide-sand text-sm">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <Link className="link" href={href(locale, `/account/orders/${o.id}`)} dir="ltr">{o.number}</Link>
                <span className="text-muted">{formatDate(o.createdAt, locale)}</span>
                <span className="tabular-nums">{formatPrice(o.totalAmount.toString(), locale)}</span>
                <Badge tone={statusTone(o.status)}>{d.orders.status[o.status]}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card p-6"><h2 className="mb-4 font-display text-2xl">{d.account.profile}</h2>
        <ProfileForm action={updateProfileAction} v={{ name: user.name, phone: full.phone ?? "", preferredLocale: user.preferredLocale, email: user.email }} />
      </section>
      <section className="card p-6"><h2 className="mb-4 font-display text-2xl">{d.account.changePassword}</h2><PasswordForm action={changePasswordAction} /></section>
    </div>
  );
}
