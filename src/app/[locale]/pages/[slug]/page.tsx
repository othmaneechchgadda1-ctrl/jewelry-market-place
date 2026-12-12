import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { alternates } from "@/lib/seo";
import { env } from "@/lib/env";
import { Alert } from "@/components/ui/alert";
import { getInfoPage, isPageSlug, LEGAL_SLUGS, PAGE_SLUGS } from "@/content/pages";
import { locales } from "@/i18n/config";

type P = PageProps<{ slug: string }>;

export function generateStaticParams() {
  return locales.flatMap((locale) => PAGE_SLUGS.map((slug) => ({ locale, slug })));
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await pageLocale(params);
  if (!isPageSlug(slug)) return {};
  const p = getInfoPage(slug, locale);
  return { title: p.title, description: p.description, alternates: alternates(locale, `/pages/${slug}`) };
}

export default async function InfoPageView({ params }: P) {
  const { locale, slug, dict: d } = await pageLocale(params);
  if (!isPageSlug(slug)) notFound();
  const p = getInfoPage(slug, locale);
  const legal = LEGAL_SLUGS.includes(slug);
  const e = env();
  return (
    <article className="container-page max-w-3xl py-12">
      <h1 className="font-display text-4xl">{p.title}</h1>
      <p className="mt-3 text-muted">{p.description}</p>
      {legal && <Alert tone="warning" className="mt-6">{d.legal.reviewNotice}</Alert>}
      <div className="mt-8 space-y-8">
        {p.sections.map((s) => (
          <section key={s.heading}>
            <h2 className="font-display text-2xl">{s.heading}</h2>
            {s.body.map((b, i) => <p key={i} className="mt-3 leading-relaxed">{b}</p>)}
          </section>
        ))}
        {slug === "contact" && (
          <section className="card p-6 text-sm">
            {e.SUPPORT_EMAIL || e.SUPPORT_PHONE ? (
              <p>{e.SUPPORT_EMAIL && <a className="link" href={`mailto:${e.SUPPORT_EMAIL}`} dir="ltr">{e.SUPPORT_EMAIL}</a>}{e.SUPPORT_EMAIL && e.SUPPORT_PHONE && " · "}{e.SUPPORT_PHONE && <span dir="ltr">{e.SUPPORT_PHONE}</span>}</p>
            ) : (
              <p className="text-muted">{d.legal.contactNotConfigured}</p>
            )}
          </section>
        )}
      </div>
    </article>
  );
}
