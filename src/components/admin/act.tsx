"use client";
import type { ReactNode } from "react";
import { ActionForm, Field, SubmitButton, type ActionResult } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";

type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

/** One-click admin action, optionally with a short text input (reason / note). */
export function Act({ action, label, className = "btn-outline btn-sm", input, inputName = "note", inputRequired, confirm }: {
  action: Action; label: string; className?: string; input?: string; inputName?: string; inputRequired?: boolean; confirm?: boolean;
}) {
  return (
    <ActionForm action={action} className="flex flex-wrap items-center gap-1.5">
      {input && <input name={inputName} required={inputRequired} maxLength={1000} placeholder={input} aria-label={input} className="input w-44 py-1 text-xs" />}
      <SubmitButton className={className} confirmText={confirm ? `${label} ?` : undefined}>{label}</SubmitButton>
    </ActionForm>
  );
}

export type FieldDef = { name: string; label: string; type?: "text" | "number" | "checkbox" | "select" | "file" | "textarea"; options?: { value: string; label: string }[]; defaultValue?: string; defaultChecked?: boolean; required?: boolean; hint?: string; dir?: "ltr" | "rtl" };

/** Generic admin form built from field definitions. */
export function AdminForm({ action, fields, submit, success, columns = 2, footer }: { action: Action; fields: FieldDef[]; submit: string; success?: string; columns?: 1 | 2 | 3; footer?: ReactNode }) {
  const { dict } = useI18n();
  const cols = columns === 3 ? "sm:grid-cols-3" : columns === 2 ? "sm:grid-cols-2" : "";
  return (
    <ActionForm action={action} successText={success ?? dict.common.saved} className={`grid gap-3 ${cols}`}>
      {fields.map((f) =>
        f.type === "checkbox" ? (
          <label key={f.name} className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name={f.name} defaultChecked={f.defaultChecked} /> {f.label}</label>
        ) : (
          <Field key={f.name} label={f.label} name={f.name} hint={f.hint}>
            {f.type === "select" ? (
              <select id={f.name} name={f.name} className="input" defaultValue={f.defaultValue}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            ) : f.type === "textarea" ? (
              <textarea id={f.name} name={f.name} className="input" defaultValue={f.defaultValue} required={f.required} />
            ) : f.type === "file" ? (
              <input id={f.name} name={f.name} type="file" accept="image/jpeg,image/png,image/webp" className="input" />
            ) : (
              <input id={f.name} name={f.name} type={f.type === "number" ? "text" : "text"} inputMode={f.type === "number" ? "decimal" : undefined} className="input" defaultValue={f.defaultValue} required={f.required} dir={f.dir} />
            )}
          </Field>
        ),
      )}
      <div className={columns > 1 ? (columns === 3 ? "sm:col-span-3" : "sm:col-span-2") : ""}>{footer}<SubmitButton>{submit}</SubmitButton></div>
    </ActionForm>
  );
}
