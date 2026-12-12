import Link from "next/link";
import { redirect } from "next/navigation";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/forms";
import { Alert } from "@/components/ui/alert";
import { getCurrentUser } from "@/server/auth/session";

export const metadata = { robots: { index: false } };

export default async function SignInPage({ params, searchParams }: PageProps) {
  const { locale, dict } = await pageLocale(params);
  const q = await searchParams;
  if (await getCurrentUser()) redirect(href(locale, "/account"));
  return (
    <AuthShell
      title={dict.auth.signInTitle}
      footer={<>{dict.auth.noAccount} <Link className="link" href={href(locale, `/auth/sign-up${sp(q.next) ? `?next=${encodeURIComponent(sp(q.next)!)}` : ""}`)}>{dict.auth.signUp}</Link></>}
    >
      {sp(q.reset) && <div className="mb-4"><Alert tone="success">{dict.auth.resetDone}</Alert></div>}
      <SignInForm next={sp(q.next)} />
    </AuthShell>
  );
}
