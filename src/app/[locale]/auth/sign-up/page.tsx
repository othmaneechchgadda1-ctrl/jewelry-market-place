import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/forms";

export const metadata = { robots: { index: false } };

export default async function SignUpPage({ params, searchParams }: PageProps) {
  const { locale, dict } = await pageLocale(params);
  const q = await searchParams;
  return (
    <AuthShell
      title={dict.auth.signUpTitle}
      footer={
        <div className="space-y-2">
          <p>{dict.auth.haveAccount} <Link className="link" href={href(locale, "/auth/sign-in")}>{dict.auth.signIn}</Link></p>
          <p><Link className="link" href={href(locale, "/sell")}>{dict.auth.sellerCta}</Link></p>
        </div>
      }
    >
      <SignUpForm next={sp(q.next)} />
    </AuthShell>
  );
}
