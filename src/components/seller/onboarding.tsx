"use client";
import { useTransition } from "react";
import { ActionForm, Field, SubmitButton, type ActionResult } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { Badge, statusTone } from "@/components/ui/badges";

type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

export const MOROCCAN_CITIES = [
  "Casablanca", "Rabat", "Marrakech", "Fès", "Tanger", "Agadir", "Meknès", "Oujda", "Kénitra", "Tétouan", "Salé", "Nador", "Mohammédia",
  "El Jadida", "Béni Mellal", "Safi", "Khouribga", "Taza", "Essaouira", "Tiznit", "Laâyoune", "Dakhla", "Ouarzazate", "Errachidia", "Settat", "Larache",
];

export type BoutiqueDefaults = {
  name?: string; address?: string; city?: string; phone?: string; email?: string | null; description?: string | null;
  legalName?: string | null; businessRegistration?: string | null; taxIdentifier?: string | null;
};

export function BoutiqueProfileForm({ action, defaults, submitLabel }: { action: Action; defaults?: BoutiqueDefaults; submitLabel: string }) {
  const { dict } = useI18n();
  const r = dict.seller.register;
  const v = defaults ?? {};
  return (
    <ActionForm action={action} className="grid gap-4 sm:grid-cols-2" successText={dict.common.saved}>
      <Field label={r.boutiqueName} name="name"><input id="name" name="name" className="input" required minLength={2} maxLength={80} defaultValue={v.name} /></Field>
      <Field label={r.city} name="city">
        <input id="city" name="city" className="input" list="ma-cities" required defaultValue={v.city} autoComplete="address-level2" />
        <datalist id="ma-cities">{MOROCCAN_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
      </Field>
      <div className="sm:col-span-2">
        <Field label={r.address} name="address"><input id="address" name="address" className="input" required minLength={5} maxLength={250} defaultValue={v.address} autoComplete="street-address" /></Field>
      </div>
      <Field label={r.contactPhone} name="phone"><input id="phone" name="phone" type="tel" className="input" required defaultValue={v.phone} placeholder="+212 6XX XX XX XX" dir="ltr" /></Field>
      <Field label={`${dict.auth.email} (${dict.common.optional})`} name="email"><input id="email" name="email" type="email" className="input" defaultValue={v.email ?? ""} dir="ltr" /></Field>
      <div className="sm:col-span-2">
        <Field label={r.description} name="description"><textarea id="description" name="description" className="input min-h-28" maxLength={3000} defaultValue={v.description ?? ""} /></Field>
      </div>
      <Field label={r.legalName} name="legalName"><input id="legalName" name="legalName" className="input" maxLength={150} defaultValue={v.legalName ?? ""} /></Field>
      <Field label={r.businessRegistration} name="businessRegistration"><input id="businessRegistration" name="businessRegistration" className="input" maxLength={100} defaultValue={v.businessRegistration ?? ""} dir="ltr" /></Field>
      <Field label={r.taxId} name="taxIdentifier"><input id="taxIdentifier" name="taxIdentifier" className="input" maxLength={60} defaultValue={v.taxIdentifier ?? ""} dir="ltr" /></Field>
      <Field label={r.logo} name="logo"><input id="logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp" className="input file:me-3 file:rounded file:border-0 file:bg-sand file:px-3 file:py-1" /></Field>
      <div className="sm:col-span-2"><SubmitButton>{submitLabel}</SubmitButton></div>
    </ActionForm>
  );
}

export type DocRow = { id: string; type: string; originalName: string; status: string; reviewNotes: string | null; createdAt: string; sizeBytes: number };

export function DocumentsManager({ docs, uploadAction, deleteAction, editable }: {
  docs: DocRow[]; uploadAction: Action; deleteAction: (id: string) => Promise<void>; editable: boolean;
}) {
  const { dict, locale } = useI18n();
  const r = dict.seller.register;
  const [pending, start] = useTransition();
  const types = Object.entries(r.docTypes) as [string, string][];
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">{r.documentsIntro}</p>
      {editable && (
        <ActionForm action={uploadAction} resetOnSuccess className="grid gap-3 rounded-xl border border-dashed border-champagne/60 bg-cream/40 p-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
          <Field label={r.docType} name="type">
            <select id="type" name="type" className="input" defaultValue="STORE_LICENCE">{types.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
          <Field label="PDF / JPG / PNG — 10 MB" name="file">
            <input id="file" name="file" type="file" required accept="application/pdf,image/jpeg,image/png" className="input file:me-3 file:rounded file:border-0 file:bg-sand file:px-3 file:py-1" />
          </Field>
          <SubmitButton className="btn-outline">{r.upload}</SubmitButton>
        </ActionForm>
      )}
      <div>
        <h3 className="mb-2 text-sm font-semibold">{r.uploaded}</h3>
        {docs.length === 0 ? <p className="text-sm text-muted">{dict.common.none}</p> : (
          <ul className="divide-y divide-sand rounded-xl border border-sand">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{(r.docTypes as Record<string, string>)[d.type] ?? d.type}</p>
                  <p className="truncate text-xs text-muted" dir="ltr">{d.originalName} · {(d.sizeBytes / 1024).toFixed(0)} KB · {new Date(d.createdAt).toLocaleDateString(locale === "ar" ? "ar-MA" : locale === "en" ? "en-GB" : "fr-MA")}</p>
                  {d.reviewNotes && <p className="mt-1 text-xs text-danger">{r.adminNote}: {d.reviewNotes}</p>}
                </div>
                <Badge tone={statusTone(d.status)}>{(r.docStatus as Record<string, string>)[d.status] ?? d.status}</Badge>
                <a className="link text-xs" href={`/api/documents/${d.id}`} target="_blank" rel="noopener">{dict.common.open}</a>
                {editable && d.status !== "ACCEPTED" && (
                  <button type="button" disabled={pending} className="text-xs text-danger hover:underline" onClick={() => { if (confirm(dict.common.delete + " ?")) start(() => deleteAction(d.id)); }}>
                    {dict.common.delete}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function SubmitApplication({ action, canSubmit, missing }: { action: Action; canSubmit: boolean; missing: string[] }) {
  const { dict } = useI18n();
  return (
    <ActionForm action={action} successText={dict.seller.register.submitted}>
      {missing.length > 0 && <ul className="mb-3 list-disc ps-5 text-sm text-warning">{missing.map((m) => <li key={m}>{m}</li>)}</ul>}
      <SubmitButton className="btn-gold">{dict.seller.register.submit}</SubmitButton>
      {!canSubmit && <span className="sr-only">{missing.join(" ")}</span>}
    </ActionForm>
  );
}
