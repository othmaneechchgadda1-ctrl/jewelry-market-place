import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatDate } from "@/i18n";
import { db } from "@/lib/db";
import { requireRole } from "@/server/auth/session";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { Act } from "@/components/admin/act";
import { userStatusAction, userAdminAction } from "@/app/actions/admin";

export default async function AdminUsers({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const me = await requireRole(locale, "ADMIN");
  const q = sp((await searchParams).q)?.trim().slice(0, 80);
  const u = d.admin.users;
  const rows = await db.user.findMany({
    where: q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } : {},
    orderBy: { createdAt: "desc" }, take: 200,
    select: { id: true, name: true, email: true, role: true, status: true, createdAt: true, sessions: { orderBy: { lastSeenAt: "desc" }, take: 1, select: { lastSeenAt: true } }, _count: { select: { orders: true } } },
  });
  return (
    <div>
      <PageHeader title={u.title} actions={<form><input name="q" defaultValue={q} placeholder={d.common.search} aria-label={d.common.search} className="input w-56 py-1.5 text-sm" /></form>} />
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>{d.auth.name}</th><th>{u.role}</th><th>{d.account.orders}</th><th>{u.lastActivity}</th><th>{d.common.status}</th><th>{d.common.actions}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td>{r.name}<p className="text-xs text-muted" dir="ltr">{r.email}</p></td>
              <td><Badge tone={r.role === "ADMIN" ? "dark" : r.role === "SELLER" ? "gold" : "neutral"}>{r.role}</Badge></td>
              <td className="tabular-nums">{r._count.orders}</td>
              <td className="text-xs">{r.sessions[0] ? formatDate(r.sessions[0].lastSeenAt, locale, true) : formatDate(r.createdAt, locale)}</td>
              <td><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
              <td className="space-y-1">
                {r.id !== me.id && (r.status === "ACTIVE"
                  ? <Act action={userStatusAction.bind(null, r.id, "SUSPENDED")} label={u.suspend} className="btn-danger btn-sm" confirm />
                  : <Act action={userStatusAction.bind(null, r.id, "ACTIVE")} label={u.activate} />)}
                {r.id !== me.id && (r.role === "ADMIN"
                  ? <Act action={userAdminAction.bind(null, r.id, false)} label={u.removeAdmin} confirm />
                  : <Act action={userAdminAction.bind(null, r.id, true)} label={u.makeAdmin} className="btn-ghost btn-sm" confirm />)}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
