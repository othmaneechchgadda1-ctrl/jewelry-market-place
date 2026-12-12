import { pageLocale, sp, type PageProps } from "@/lib/page";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/forms";
import { Alert } from "@/components/ui/alert";

export const metadata = { robots: { index: false } };

export default async function ResetPage({ params, searchParams }: PageProps) {
  const { dict } = await pageLocale(params);
  const token = sp((await searchParams).token);
  return (
    <AuthShell title={dict.auth.resetTitle}>
      {token ? <ResetForm token={token} /> : <Alert tone="error">{dict.auth.invalidToken}</Alert>}
    </AuthShell>
  );
}
