import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Inter, Cormorant_Garamond, Noto_Naskh_Arabic } from "next/font/google";
import "../globals.css";
import { getDictionary, isLocale, locales, dir, type Locale } from "@/i18n";
import { I18nProvider } from "@/components/providers";
import { getCurrentUser } from "@/server/auth/session";
import { publicDictionary } from "@/i18n/public";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { siteUrl } from "@/lib/seo";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-cormorant", display: "swap" });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], variable: "--font-naskh", display: "swap" });

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: `${d.meta.siteName} — ${d.meta.tagline}`, template: `%s · ${d.meta.siteName}` },
    description: d.meta.description,
    openGraph: { siteName: d.meta.siteName, locale, type: "website" },
  };
}

export const viewport: Viewport = { themeColor: "#faf7f2", width: "device-width", initialScale: 1 };

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale as Locale);
  const user = await getCurrentUser();
  // Buyers and guests never receive seller/admin pricing vocabulary in the client bundle payload.
  const clientDict = user?.role === "SELLER" || user?.role === "ADMIN" ? dict : publicDictionary(dict);
  return (
    <html lang={locale} dir={dir(locale)} className={`${inter.variable} ${cormorant.variable} ${naskh.variable}`}>
      <body className="flex min-h-screen flex-col">
        <I18nProvider locale={locale} dict={clientDict}>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded focus:bg-cream focus:px-4 focus:py-2">
            Skip to content
          </a>
          <Header locale={locale} />
          <main id="main" className="flex-1">{children}</main>
          <Footer locale={locale} />
        </I18nProvider>
      </body>
    </html>
  );
}
