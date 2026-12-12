import { pageLocale, type PageProps } from "@/lib/page";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotForm } from "@/components/auth/forms";

export const metadata = { robots: { index: false } };

export default async function ForgotPage({ params }: PageProps) {
  const { dict } = await pageLocale(params);
  return <AuthShell title={dict.auth.resetTitle} intro={dict.auth.resetIntro}><ForgotForm /></AuthShell>;
}
