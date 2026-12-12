"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/providers";
import { fmt } from "@/i18n";
import { errorMessage } from "@/lib/errors-i18n";
import { MarginEditor, defaultMargin, type MarginConfig } from "./margin-editor";
import type { ActionResult } from "@/components/forms/action-form";

type Option = { id: string; name: string };
export type RuleValue = { id?: string; name: string; isDefault: boolean; isActive: boolean; config: MarginConfig };

export function RuleEditor({ initial, save, remove, categories, metals, onDone }: {
  initial?: RuleValue; save: (payload: unknown) => Promise<ActionResult>; remove?: (id: string) => Promise<void>;
  categories: Option[]; metals: Option[]; onDone?: () => void;
}) {
  const { dict } = useI18n();
  const p = dict.seller.pricingRules;
  const router = useRouter();
  const [v, setV] = useState<RuleValue>(initial ?? { name: "", isDefault: false, isActive: true, config: defaultMargin("FIXED_PER_GRAM") });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const id = v.id ?? "new";

  const submit = () => start(async () => {
    const r = await save(v);
    if (r.ok) {
      const data = r.data as { count: number; id: string };
      setMsg({ ok: true, text: fmt(p.saved, { count: data.count }) });
      if (!v.id) setV({ name: "", isDefault: false, isActive: true, config: defaultMargin("FIXED_PER_GRAM") });
      router.refresh();
      onDone?.();
    } else {
      const codes = Object.values(r.fieldErrors ?? {}).flat();
      const text = codes.length ? [...new Set(codes.map((c) => { const t = errorMessage(dict, c); return t === dict.errors.generic ? dict.errors.validation : t; }))].join(" ") : errorMessage(dict, r.error);
      setMsg({ ok: false, text });
    }
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <div><label className="label" htmlFor={`rule-${id}-name`}>{p.name}</label><input id={`rule-${id}-name`} className="input" maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.isDefault} onChange={(e) => setV({ ...v, isDefault: e.target.checked })} /> {p.default}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> {p.active}</label>
      </div>
      <MarginEditor value={v.config} onChange={(config) => setV({ ...v, config })} categories={categories} metals={metals} idPrefix={`rule-${id}`} />
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-primary" disabled={pending || !v.name.trim()} onClick={submit}>{pending ? dict.common.loading : dict.common.save}</button>
        {v.id && remove && (
          <button type="button" className="btn-ghost text-danger" disabled={pending} onClick={() => { if (confirm(`${dict.common.delete} « ${v.name} » ?`)) start(async () => { await remove(v.id!); router.refresh(); }); }}>{dict.common.delete}</button>
        )}
      </div>
    </div>
  );
}
