import { pageLocale, type PageProps } from "@/lib/page";
import { db } from "@/lib/db";
import { mediaUrl } from "@/server/storage";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badges";
import { Act, AdminForm } from "@/components/admin/act";
import { createBannerAction, deleteBannerAction, toggleBannerAction } from "@/app/actions/admin";

type Content = Record<string, { title?: string; subtitle?: string }>;

export default async function AdminBanners({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const b = d.admin.banners;
  const rows = await db.homepageBanner.findMany({ orderBy: [{ position: "asc" }, { createdAt: "desc" }] });
  return (
    <div className="space-y-6">
      <PageHeader title={b.title} />
      <ul className="space-y-3">
        {rows.length === 0 && <li className="text-sm text-muted">{d.common.noData}</li>}
        {rows.map((r) => {
          const c = (r.content as Content)[locale] ?? (r.content as Content).fr ?? {};
          const img = mediaUrl(r.imageKey);
          return (
            <li key={r.id} className="card flex flex-wrap items-center gap-4 p-4 text-sm">
              {img ? <img src={img} alt="" className="h-16 w-28 rounded-lg object-cover" /> : <div className="h-16 w-28 rounded-lg bg-sand" />}
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.title} {!r.isActive && <Badge tone="danger">{b.hidden}</Badge>}</p>
                {c.subtitle && <p className="text-muted">{c.subtitle}</p>}
                {r.link && <p className="text-xs text-muted" dir="ltr">{r.link}</p>}
              </div>
              <Act action={toggleBannerAction.bind(null, r.id)} label={r.isActive ? b.hide : b.show} />
              <Act action={deleteBannerAction.bind(null, r.id)} label={d.common.delete} className="btn-danger btn-sm" confirm />
            </li>
          );
        })}
      </ul>
      <section className="card p-6">
        <h2 className="mb-4 font-display text-xl">{b.add}</h2>
        <AdminForm action={createBannerAction} submit={b.add} columns={3} fields={[
          { name: "titleFr", label: b.titleFr, required: true },
          { name: "titleEn", label: b.titleEn, required: true },
          { name: "titleAr", label: b.titleAr, required: true, dir: "rtl" },
          { name: "subtitleFr", label: b.subtitleFr },
          { name: "subtitleEn", label: b.subtitleEn },
          { name: "subtitleAr", label: b.subtitleAr, dir: "rtl" },
          { name: "link", label: b.link, dir: "ltr" },
          { name: "position", label: b.position, type: "number", defaultValue: "0" },
          { name: "image", label: b.image, type: "file" },
        ]} />
      </section>
    </div>
  );
}
