import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { href } from "@/i18n";

export default async function Forbidden({ params }: PageProps) {
  const { locale, dict } = await pageLocale(params);
  return (
    <div className="container-page py-24 text-center">
      <p className="eyebrow">403</p>
      <h1 className="mt-3 font-display text-4xl">{dict.errors.forbidden}</h1>
      <Link href={href(locale)} className="btn-primary mt-8">{dict.errors.goHome}</Link>
    </div>
  );
}
