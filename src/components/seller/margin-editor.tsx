"use client";
import { useI18n } from "@/components/providers";

/**
 * Safe, form-based margin rule builder. Produces a JSON config that the server
 * validates against the margin zod schemas — there is no formula or code input.
 */

import { defaultMargin, type AdvancedMargin, type Condition, type MarginConfig, type SimpleMargin, type Tranche } from "./margin-types";
export { defaultMargin, type MarginConfig } from "./margin-types";
type Option = { id: string; name: string };

const num = "input tabular-nums";

export function MarginEditor({ value, onChange, categories, metals, allowAdvanced = true, idPrefix = "m" }: {
  value: MarginConfig; onChange: (v: MarginConfig) => void; categories: Option[]; metals: Option[]; allowAdvanced?: boolean; idPrefix?: string;
}) {
  const { dict } = useI18n();
  const m = dict.seller.margin;
  const methods = (["FIXED_PER_GRAM", "FIXED_PER_PRODUCT", "WEIGHT_TRANCHES", "PERCENTAGE", ...(allowAdvanced ? ["ADVANCED"] : [])] as MarginConfig["method"][]);
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label={dict.seller.pricingRules.method} className="flex flex-wrap gap-2">
        {methods.map((k) => (
          <button
            key={k} type="button" role="radio" aria-checked={value.method === k}
            onClick={() => value.method !== k && onChange(defaultMargin(k))}
            className={`rounded-full border px-3 py-1.5 text-xs transition ${value.method === k ? "border-charcoal bg-charcoal text-cream" : "border-sand hover:border-champagne"}`}
          >
            {m[k]}
          </button>
        ))}
      </div>
      {value.method === "ADVANCED"
        ? <AdvancedEditor value={value} onChange={onChange} categories={categories} metals={metals} idPrefix={idPrefix} />
        : <SimpleEditor value={value} onChange={onChange} idPrefix={idPrefix} />}
    </div>
  );
}

function SimpleEditor({ value, onChange, idPrefix }: { value: SimpleMargin; onChange: (v: SimpleMargin) => void; idPrefix: string }) {
  const { dict } = useI18n();
  const m = dict.seller.margin;
  if (value.method === "FIXED_PER_GRAM") return (
    <div className="max-w-xs"><label className="label" htmlFor={`${idPrefix}-apg`}>{m.amountPerGram}</label>
      <input id={`${idPrefix}-apg`} className={num} inputMode="decimal" dir="ltr" value={value.amountPerGram} onChange={(e) => onChange({ ...value, amountPerGram: e.target.value })} /></div>
  );
  if (value.method === "FIXED_PER_PRODUCT") return (
    <div className="max-w-xs"><label className="label" htmlFor={`${idPrefix}-amt`}>{m.amount}</label>
      <input id={`${idPrefix}-amt`} className={num} inputMode="decimal" dir="ltr" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })} /></div>
  );
  if (value.method === "PERCENTAGE") return (
    <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
      <div><label className="label" htmlFor={`${idPrefix}-pct`}>{m.percent}</label>
        <input id={`${idPrefix}-pct`} className={num} inputMode="decimal" dir="ltr" value={value.percent} onChange={(e) => onChange({ ...value, percent: e.target.value })} /></div>
      <div><label className="label" htmlFor={`${idPrefix}-base`}>{m.base}</label>
        <select id={`${idPrefix}-base`} className="input" value={value.base} onChange={(e) => onChange({ ...value, base: e.target.value })}>
          {Object.entries(m.bases).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></div>
    </div>
  );
  // WEIGHT_TRANCHES — the bracket that contains the pricing weight applies to the WHOLE weight.
  const t = value.tranches;
  const set = (i: number, patch: Partial<Tranche>) => onChange({ ...value, tranches: t.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">{m.tranches}</p>
      {t.map((x, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
          <div><label className="label text-[11px]" htmlFor={`${idPrefix}-t${i}-min`}>{m.from}</label><input id={`${idPrefix}-t${i}-min`} className={num} inputMode="decimal" dir="ltr" value={x.minGrams} onChange={(e) => set(i, { minGrams: e.target.value })} /></div>
          <div><label className="label text-[11px]" htmlFor={`${idPrefix}-t${i}-max`}>{m.to}</label><input id={`${idPrefix}-t${i}-max`} className={num} inputMode="decimal" dir="ltr" value={x.maxGrams ?? ""} placeholder="∞" onChange={(e) => set(i, { maxGrams: e.target.value.trim() === "" ? null : e.target.value })} /></div>
          <div><label className="label text-[11px]" htmlFor={`${idPrefix}-t${i}-apg`}>{m.amountPerGram}</label><input id={`${idPrefix}-t${i}-apg`} className={num} inputMode="decimal" dir="ltr" value={x.amountPerGram} onChange={(e) => set(i, { amountPerGram: e.target.value })} /></div>
          <button type="button" className="btn-ghost btn-sm text-danger" disabled={t.length <= 1} aria-label={dict.common.delete} onClick={() => onChange({ ...value, tranches: t.filter((_, j) => j !== i) })}>✕</button>
        </div>
      ))}
      <button
        type="button" className="btn-outline btn-sm"
        onClick={() => {
          const last = t[t.length - 1];
          const lastMin = Number(last?.minGrams ?? 0);
          const newMax = String(lastMin + 5);
          onChange({ ...value, tranches: [...t.slice(0, -1), { ...last, maxGrams: newMax }, { minGrams: newMax, maxGrams: null, amountPerGram: last?.amountPerGram ?? "0" }] });
        }}
      >+ {m.addTranche}</button>
    </div>
  );
}

function AdvancedEditor({ value, onChange, categories, metals, idPrefix }: { value: AdvancedMargin; onChange: (v: AdvancedMargin) => void; categories: Option[]; metals: Option[]; idPrefix: string }) {
  const { dict } = useI18n();
  const m = dict.seller.margin;
  const setRule = (i: number, patch: Partial<AdvancedMargin["rules"][number]>) => onChange({ ...value, rules: value.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">{m.rules}</p>
      {value.rules.map((r, i) => (
        <div key={i} className="rounded-xl border border-sand p-4">
          <div className="mb-3 flex items-end gap-2">
            <div className="flex-1"><label className="label" htmlFor={`${idPrefix}-r${i}`}>{i + 1}. {m.ruleName}</label><input id={`${idPrefix}-r${i}`} className="input" maxLength={80} value={r.name} onChange={(e) => setRule(i, { name: e.target.value })} /></div>
            <button type="button" className="btn-ghost btn-sm text-danger" disabled={value.rules.length <= 1} onClick={() => onChange({ ...value, rules: value.rules.filter((_, j) => j !== i) })}>{dict.common.delete}</button>
          </div>
          <p className="label">{m.conditions}</p>
          <div className="space-y-2">
            {r.conditions.map((c, ci) => (
              <ConditionRow
                key={ci} value={c} categories={categories} metals={metals}
                onChange={(nc) => setRule(i, { conditions: r.conditions.map((x, k) => (k === ci ? nc : x)) })}
                onRemove={r.conditions.length > 1 ? () => setRule(i, { conditions: r.conditions.filter((_, k) => k !== ci) }) : undefined}
              />
            ))}
            <button type="button" className="btn-ghost btn-sm" onClick={() => setRule(i, { conditions: [...r.conditions, { field: "WEIGHT", op: "GTE", value: "0" }] })}>+ {m.addCondition}</button>
          </div>
          <p className="label mt-3">{m.then}</p>
          <SimpleMethodPicker value={r.margin} onChange={(mg) => setRule(i, { margin: mg })} idPrefix={`${idPrefix}-r${i}m`} />
        </div>
      ))}
      <button type="button" className="btn-outline btn-sm" onClick={() => onChange({ ...value, rules: [...value.rules, { name: "", conditions: [{ field: "WEIGHT", op: "GTE", value: "0" }], margin: { method: "FIXED_PER_GRAM", amountPerGram: "50" } }] })}>+ {m.addRule}</button>
      <div className="rounded-xl bg-cream/60 p-4">
        <p className="label">{m.fallback}</p>
        <SimpleMethodPicker value={value.fallback} onChange={(fb) => onChange({ ...value, fallback: fb })} idPrefix={`${idPrefix}-fb`} />
      </div>
    </div>
  );
}

function SimpleMethodPicker({ value, onChange, idPrefix }: { value: SimpleMargin; onChange: (v: SimpleMargin) => void; idPrefix: string }) {
  const { dict } = useI18n();
  return (
    <div className="space-y-2">
      <select className="input max-w-xs" aria-label={dict.seller.pricingRules.method} value={value.method} onChange={(e) => onChange(defaultMargin(e.target.value as SimpleMargin["method"]) as SimpleMargin)}>
        {(["FIXED_PER_GRAM", "FIXED_PER_PRODUCT", "WEIGHT_TRANCHES", "PERCENTAGE"] as const).map((k) => <option key={k} value={k}>{dict.seller.margin[k]}</option>)}
      </select>
      <SimpleEditor value={value} onChange={onChange} idPrefix={idPrefix} />
    </div>
  );
}

function ConditionRow({ value, onChange, onRemove, categories, metals }: { value: Condition; onChange: (c: Condition) => void; onRemove?: () => void; categories: Option[]; metals: Option[] }) {
  const { dict } = useI18n();
  const m = dict.seller.margin;
  const changeField = (field: Condition["field"]) => {
    if (field === "WEIGHT" || field === "BASE_COST") onChange({ field, op: "LT", value: "0" });
    else if (field === "HAS_STONES") onChange({ field, op: "EQ", value: true });
    else onChange({ field, op: "IN", value: [] });
  };
  const opts = value.field === "CATEGORY" ? categories : metals;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className="input w-auto" aria-label="field" value={value.field} onChange={(e) => changeField(e.target.value as Condition["field"])}>
        {Object.entries(m.fields).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      {(value.field === "WEIGHT" || value.field === "BASE_COST") && (
        <>
          <select className="input w-auto" aria-label="operator" value={value.op} onChange={(e) => onChange({ ...value, op: e.target.value })}>
            {(["LT", "LTE", "GT", "GTE", "EQ"] as const).map((k) => <option key={k} value={k}>{m.ops[k]}</option>)}
          </select>
          <input className="input w-28 tabular-nums" inputMode="decimal" dir="ltr" aria-label="value" value={value.value} onChange={(e) => onChange({ ...value, value: e.target.value })} />
        </>
      )}
      {value.field === "HAS_STONES" && (
        <select className="input w-auto" aria-label="value" value={String(value.value)} onChange={(e) => onChange({ ...value, value: e.target.value === "true" })}>
          <option value="true">{dict.common.yes}</option><option value="false">{dict.common.no}</option>
        </select>
      )}
      {(value.field === "CATEGORY" || value.field === "METAL") && (
        <>
          <select className="input w-auto" aria-label="operator" value={value.op} onChange={(e) => onChange({ ...value, op: e.target.value as "IN" | "NOT_IN" })}>
            <option value="IN">{m.ops.IN}</option><option value="NOT_IN">{m.ops.NOT_IN}</option>
          </select>
          <select
            multiple className="input h-24 min-w-48 flex-1" aria-label="values" value={value.value}
            onChange={(e) => onChange({ ...value, value: [...e.target.selectedOptions].map((o) => o.value) })}
          >
            {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </>
      )}
      {onRemove && <button type="button" className="btn-ghost btn-sm text-danger" aria-label={dict.common.delete} onClick={onRemove}>✕</button>}
    </div>
  );
}
