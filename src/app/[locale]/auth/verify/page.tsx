import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { AuthShell } from "@/components/auth/auth-shell";
import { Alert } from "@/components/ui/alert";
import { verifyEmail } from "@/app/actions/auth";

export const metadata = { robots: { index: false } };

export default async function VerifyPage({ params, searchParams }: PageProps) {
  const { locale, dict } = await pageLocale(params);
  const token = sp((await searchParams).token);
  const ok = token ? await verifyEmail(token) : false;
  return (
    <AuthShell title={dict.auth.verifyBanner}>
      <Alert tone={ok ? "success" : "error"}>{ok ? dict.auth.verified : dict.auth.invalidToken}</Alert>
      <Link href={href(locale, "/account")} className="btn-primary mt-6 w-full">{dict.account.title}</Link>
    </AuthShell>
  );
}
