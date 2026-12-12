"use client";
import { ActionForm, Field, SubmitButton, type ActionResult } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";

type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

export function BoutiqueSettingsForm({ action, v }: { action: Action; v: { deliveryFee: string; freeDeliveryThreshold: string; codEnabled: boolean; priceRounding: string } }) {
  const { dict } = useI18n();
  const s = dict.seller.settings;
  return (
    <ActionForm action={action} successText={s.saved} className="grid gap-4 sm:grid-cols-2">
      <Field label={s.deliveryFee} name="deliveryFee"><input id="deliveryFee" name="deliveryFee" inputMode="decimal" dir="ltr" className="input tabular-nums" defaultValue={v.deliveryFee} required /></Field>
      <Field label={s.freeDeliveryThreshold} name="freeDeliveryThreshold"><input id="freeDeliveryThreshold" name="freeDeliveryThreshold" inputMode="decimal" dir="ltr" className="input tabular-nums" defaultValue={v.freeDeliveryThreshold} /></Field>
      <Field label={s.rounding} name="priceRounding">
        <select id="priceRounding" name="priceRounding" className="input" defaultValue={v.priceRounding}>
          {Object.entries(s.roundingOptions).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="codEnabled" defaultChecked={v.codEnabled} /> {s.codEnabled}</label>
      <div className="sm:col-span-2"><SubmitButton>{dict.common.save}</SubmitButton></div>
    </ActionForm>
  );
}

export function GooglePlaceForm({ save, sync, placeId, configured, status }: { save: Action; sync: Action; placeId: string; configured: boolean; status: string | null }) {
  const { dict } = useI18n();
  const s = dict.seller.settings;
  return (
    <div className="space-y-3">
      <ActionForm action={save} successText={dict.common.saved} className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1"><Field label={s.googlePlaceId} name="placeId" hint={s.googleHelp}><input id="placeId" name="placeId" className="input" dir="ltr" defaultValue={placeId} placeholder="ChIJ…" /></Field></div>
        <SubmitButton className="btn-outline">{dict.common.save}</SubmitButton>
      </ActionForm>
      {!configured && <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">{s.googleNotConfigured}</p>}
      {status && <p className="text-xs text-muted">{status}</p>}
      {placeId && configured && <ActionForm action={sync} successText={dict.common.saved}><SubmitButton className="btn-ghost btn-sm">{s.googleSync}</SubmitButton></ActionForm>}
    </div>
  );
}
