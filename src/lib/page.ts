import { notFound } from "next/navigation";
import { getDictionary, isLocale, type Locale } from "@/i18n";

export type PageProps<P = object> = { params: Promise<{ locale: string } & P>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function pageLocale<P>(params: Promise<{ locale: string } & P>) {
  const p = await params;
  if (!isLocale(p.locale)) notFound();
  const locale = p.locale as Locale;
  return { ...p, locale, dict: getDictionary(locale) };
}

export function sp(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
