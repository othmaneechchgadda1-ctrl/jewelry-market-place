"use client";
import Link from "next/link";
import { ActionForm, Field, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { href } from "@/i18n/config";
import { signInAction, signUpAction, forgotPasswordAction, resetPasswordAction, resendVerificationAction } from "@/app/actions/auth";

export function SignInForm({ next }: { next?: string }) {
  const { locale, dict } = useI18n();
  return (
    <ActionForm action={signInAction.bind(null, locale)} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label={dict.auth.email} name="email"><input id="email" name="email" type="email" autoComplete="email" required className="input" /></Field>
      <Field label={dict.auth.password} name="password"><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></Field>
      <div className="flex justify-end text-sm"><Link className="link" href={href(locale, "/auth/forgot")}>{dict.auth.forgot}</Link></div>
      <SubmitButton className="btn-primary w-full">{dict.auth.signIn}</SubmitButton>
    </ActionForm>
  );
}

export function SignUpForm({ asSeller, next }: { asSeller?: boolean; next?: string }) {
  const { locale, dict } = useI18n();
  return (
    <ActionForm action={signUpAction.bind(null, locale)} className="space-y-4">
      <input type="hidden" name="asSeller" value={asSeller ? "1" : "0"} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label={dict.auth.name} name="name"><input id="name" name="name" autoComplete="name" required minLength={2} maxLength={100} className="input" /></Field>
      <Field label={dict.auth.email} name="email"><input id="email" name="email" type="email" autoComplete="email" required className="input" /></Field>
      <Field label={dict.auth.phone} name="phone"><input id="phone" name="phone" type="tel" autoComplete="tel" required placeholder="06 12 34 56 78" className="input ltr-nums text-start" dir="ltr" /></Field>
      <Field label={dict.auth.password} name="password" hint={dict.auth.passwordRule}>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="input" />
      </Field>
      <SubmitButton className="btn-primary w-full">{dict.auth.signUp}</SubmitButton>
    </ActionForm>
  );
}

export function ForgotForm() {
  const { dict } = useI18n();
  return (
    <ActionForm action={forgotPasswordAction} className="space-y-4" successText={dict.auth.resetSent}>
      <Field label={dict.auth.email} name="email"><input id="email" name="email" type="email" required className="input" /></Field>
      <SubmitButton className="btn-primary w-full">{dict.auth.resetSend}</SubmitButton>
    </ActionForm>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { locale, dict } = useI18n();
  return (
    <ActionForm action={resetPasswordAction.bind(null, locale)} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label={dict.auth.newPassword} name="password" hint={dict.auth.passwordRule}>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="input" />
      </Field>
      <SubmitButton className="btn-primary w-full">{dict.common.save}</SubmitButton>
    </ActionForm>
  );
}

export function ResendVerification() {
  const { dict } = useI18n();
  return (
    <ActionForm action={resendVerificationAction} successText={dict.auth.resent} className="inline">
      <SubmitButton className="btn-ghost btn-sm underline">{dict.auth.resend}</SubmitButton>
    </ActionForm>
  );
}
