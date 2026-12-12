"use client";
import { useState, useTransition } from "react";
import { ActionForm, Field, SubmitButton, type ActionResult } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { MOROCCAN_CITIES } from "@/components/seller/onboarding";

type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

export function ProfileForm({ action, v }: { action: Action; v: { name: string; phone: string; preferredLocale: string; email: string } }) {
  const { dict } = useI18n();
  return (
    <ActionForm action={action} successText={dict.account.profileSaved} className="grid gap-4 sm:grid-cols-2">
      <Field label={dict.auth.name} name="name"><input id="name" name="name" className="input" required defaultValue={v.name} autoComplete="name" /></Field>
      <Field label={dict.auth.email} name="email"><input id="email" className="input bg-sand/40" disabled value={v.email} dir="ltr" /></Field>
      <Field label={dict.auth.phone} name="phone"><input id="phone" name="phone" type="tel" className="input" defaultValue={v.phone} dir="ltr" autoComplete="tel" /></Field>
      <Field label={dict.account.preferredLanguage} name="preferredLocale">
        <select id="preferredLocale" name="preferredLocale" className="input" defaultValue={v.preferredLocale}>
          <option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option>
        </select>
      </Field>
      <div className="sm:col-span-2"><SubmitButton>{dict.common.save}</SubmitButton></div>
    </ActionForm>
  );
}

export function PasswordForm({ action }: { action: Action }) {
  const { dict } = useI18n();
  return (
    <ActionForm action={action} successText={dict.account.passwordChanged} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
      <Field label={dict.account.currentPassword} name="currentPassword"><input id="currentPassword" name="currentPassword" type="password" className="input" required autoComplete="current-password" /></Field>
      <Field label={dict.auth.newPassword} name="newPassword" hint={dict.auth.passwordRule}><input id="newPassword" name="newPassword" type="password" className="input" required minLength={10} autoComplete="new-password" /></Field>
      <div className="sm:col-span-2"><SubmitButton className="btn-outline">{dict.account.changePassword}</SubmitButton></div>
    </ActionForm>
  );
}

export type AddressValue = { label: string | null; fullName: string; phone: string; line1: string; line2: string | null; city: string; postalCode: string | null; instructions: string | null; isDefault: boolean };

export function AddressForm({ action, v, onDone }: { action: Action; v?: AddressValue; onDone?: () => void }) {
  const { dict } = useI18n();
  const c = dict.checkout;
  return (
    <ActionForm action={action} successText={dict.common.saved} resetOnSuccess={!v} onSuccess={onDone} className="grid gap-3 sm:grid-cols-2">
      <Field label={dict.account.label} name="label"><input id="label" name="label" className="input" maxLength={40} defaultValue={v?.label ?? ""} /></Field>
      <Field label={c.fullName} name="fullName"><input id="fullName" name="fullName" className="input" required defaultValue={v?.fullName} autoComplete="name" /></Field>
      <Field label={c.phone} name="phone"><input id="phone" name="phone" type="tel" className="input" required dir="ltr" defaultValue={v?.phone} autoComplete="tel" /></Field>
      <Field label={c.city} name="city">
        <input id="city" name="city" className="input" list="ma-cities-addr" required defaultValue={v?.city} autoComplete="address-level2" />
        <datalist id="ma-cities-addr">{MOROCCAN_CITIES.map((x) => <option key={x} value={x} />)}</datalist>
      </Field>
      <div className="sm:col-span-2"><Field label={c.line1} name="line1"><input id="line1" name="line1" className="input" required defaultValue={v?.line1} autoComplete="address-line1" /></Field></div>
      <Field label={c.line2} name="line2"><input id="line2" name="line2" className="input" defaultValue={v?.line2 ?? ""} autoComplete="address-line2" /></Field>
      <Field label={c.postalCode} name="postalCode"><input id="postalCode" name="postalCode" className="input" dir="ltr" defaultValue={v?.postalCode ?? ""} autoComplete="postal-code" /></Field>
      <div className="sm:col-span-2"><Field label={c.instructions} name="instructions"><textarea id="instructions" name="instructions" className="input" maxLength={500} defaultValue={v?.instructions ?? ""} /></Field></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isDefault" defaultChecked={v?.isDefault} /> {dict.account.makeDefault}</label>
      <div className="sm:col-span-2"><SubmitButton>{dict.common.save}</SubmitButton></div>
    </ActionForm>
  );
}

export function AddressCard({ v, update, remove, makeDefault }: { v: AddressValue & { id: string }; update: Action; remove: (id: string) => Promise<void>; makeDefault: (id: string) => Promise<void> }) {
  const { dict } = useI18n();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="card p-5">
      {editing ? <AddressForm action={update} v={v} onDone={() => setEditing(false)} /> : (
        <>
          <div className="mb-2 flex items-center gap-2">
            <p className="font-medium">{v.label || v.fullName}</p>
            {v.isDefault && <span className="rounded-full bg-champagne-light px-2 py-0.5 text-[11px] text-champagne-dark">{dict.account.default}</span>}
          </div>
          <p className="text-sm text-muted">{v.fullName} · <span dir="ltr">{v.phone}</span></p>
          <p className="text-sm text-muted">{v.line1}{v.line2 ? `, ${v.line2}` : ""}, {v.city} {v.postalCode}</p>
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <button type="button" className="link" onClick={() => setEditing(true)}>{dict.account.editAddress}</button>
            {!v.isDefault && <button type="button" className="link" disabled={pending} onClick={() => start(() => makeDefault(v.id))}>{dict.account.makeDefault}</button>}
            <button type="button" className="text-danger hover:underline" disabled={pending} onClick={() => { if (confirm(`${dict.common.delete} ?`)) start(() => remove(v.id)); }}>{dict.common.delete}</button>
          </div>
        </>
      )}
    </div>
  );
}

export function RequestForm({ action, label, withNote, danger }: { action: Action; label: string; withNote?: boolean; danger?: boolean }) {
  const { dict } = useI18n();
  return (
    <ActionForm action={action} successText={dict.account.dataRequested} className="space-y-2">
      {withNote && <textarea name="note" maxLength={1000} className="input min-h-20" aria-label={dict.orders.requestReason} placeholder={dict.orders.requestReason} />}
      <SubmitButton className={danger ? "btn-danger" : "btn-outline"} confirmText={danger ? `${label} ?` : undefined}>{label}</SubmitButton>
    </ActionForm>
  );
}

export function ActionButton({ action, label, className = "link text-sm" }: { action: () => Promise<void>; label: string; className?: string }) {
  const [pending, start] = useTransition();
  return <button type="button" className={className} disabled={pending} onClick={() => start(() => action())}>{label}</button>;
}
