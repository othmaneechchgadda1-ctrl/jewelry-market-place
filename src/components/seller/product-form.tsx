"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useI18n } from "@/components/providers";
import { formatPrice } from "@/i18n";
import { errorMessage } from "@/lib/errors-i18n";
import type { ActionResult } from "@/components/forms/action-form";
import { MarginEditor } from "./margin-editor";

import { emptyProduct, toPayload, type Breakdown, type Img, type LocaleKey, type Option, type ProductFormValue, type Stone } from "./product-form-value";
export { emptyProduct, type ProductFormValue };

const LOCALES: LocaleKey[] = ["fr", "en", "ar"];
const LOCALE_NAMES: Record<LocaleKey, string> = { fr: "Français", en: "English", ar: "العربية" };

export function ProductForm({
  initial, productId, categories, collections, metals, stoneTypes, rules, translationEnabled, canPublish,
  save, preview, upload, status,
}: {
  initial: ProductFormValue; productId: string | null;
  categories: (Option & { depth: number })[]; collections: Option[]; metals: (Option & { code: string })[]; stoneTypes: Option[];
  rules: (Option & { isDefault: boolean; method: string })[]; translationEnabled: boolean; canPublish: boolean; status?: string;
  save: (id: string | null, payload: unknown, publish: boolean) => Promise<ActionResult>;
  preview: (payload: unknown) => Promise<ActionResult>;
  upload: (fd: FormData) => Promise<ActionResult>;
}) {
  const { dict, locale } = useI18n();
  const f = dict.seller.form;
  const [v, setV] = useState<ProductFormValue>(initial);
  const [tab, setTab] = useState<LocaleKey>(initial.sourceLocale);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [breakdown, setBreakdown] = useState<Breakdown | null>(null);
  const [previewState, setPreviewState] = useState<"idle" | "loading" | "missing" | "invalid">("idle");
  const [uploading, setUploading] = useState(0);
  const [saving, startSave] = useTransition();
  const set = <K extends keyof ProductFormValue>(k: K, val: ProductFormValue[K]) => setV((p) => ({ ...p, [k]: val }));
  const err = (k: string) => errors[k]?.length ? [...new Set(errors[k].map((c) => { const t = errorMessage(dict, c); return t === dict.errors.generic ? dict.errors.validation : t; }))].join(" ") : null;

  // Live, server-authoritative price preview (debounced).
  const pricingKey = useMemo(() => JSON.stringify([v.metalId, v.categoryId, v.totalWeight, v.pricingWeight, v.middlemanPerGram, v.otherCharges, v.marginSource, v.pricingRuleId, v.marginConfig, v.priceOverride, v.stones]), [v]);
  const reqId = useRef(0);
  useEffect(() => {
    if (!v.pricingWeight || !v.totalWeight) { setBreakdown(null); setPreviewState("idle"); return; }
    const id = ++reqId.current;
    setPreviewState("loading");
    const t = setTimeout(async () => {
      const r = await preview(toPayload(v));
      if (id !== reqId.current) return;
      if (r.ok) {
        const b = (r.data as { breakdown: Breakdown | null }).breakdown;
        setBreakdown(b);
        setPreviewState(b ? "idle" : "missing");
      } else { setBreakdown(null); setPreviewState("invalid"); }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pricingKey]);

  const uploadFiles = async (files: FileList | File[]) => {
    const list = [...files].slice(0, 12 - v.images.length);
    setUploading((n) => n + list.length);
    for (const file of list) {
      const fd = new FormData();
      fd.append("file", file);
      const r = await upload(fd);
      setUploading((n) => n - 1);
      if (r.ok) setV((p) => ({ ...p, images: [...p.images, r.data as Img] }));
      else setBanner({ ok: false, text: `${file.name}: ${errorMessage(dict, r.error)}` });
    }
  };
  const moveImage = (i: number, dirn: -1 | 1) => setV((p) => {
    const j = i + dirn;
    if (j < 0 || j >= p.images.length) return p;
    const imgs = [...p.images];
    [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
    const main = p.mainImageIndex === i ? j : p.mainImageIndex === j ? i : p.mainImageIndex;
    return { ...p, images: imgs, mainImageIndex: main };
  });
  const removeImage = (i: number) => setV((p) => ({ ...p, images: p.images.filter((_, k) => k !== i), mainImageIndex: p.mainImageIndex === i ? 0 : p.mainImageIndex > i ? p.mainImageIndex - 1 : p.mainImageIndex }));

  const submit = (publish: boolean) => startSave(async () => {
    setBanner(null);
    const r = await save(productId, toPayload(v), publish);
    if (r.ok) { setErrors({}); setBanner({ ok: true, text: publish ? dict.seller.products.published : dict.seller.products.savedDraft }); }
    else {
      setErrors(r.fieldErrors ?? {});
      setBanner({ ok: false, text: errorMessage(dict, r.error) });
      if (r.fieldErrors?.title || r.fieldErrors?.description) setTab(v.sourceLocale);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  const selectedMetal = metals.find((m) => m.id === v.metalId);
  const tr = v.translations[tab];

  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        {banner && <p role={banner.ok ? "status" : "alert"} className={`rounded-lg border px-3 py-2 text-sm ${banner.ok ? "border-success/30 bg-success/5 text-success" : "border-danger/30 bg-danger/5 text-danger"}`}>{banner.text}</p>}

        {/* Information & translations */}
        <section className="card p-6">
          <h2 className="mb-4 font-display text-2xl">{f.info}</h2>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="sourceLocale">{f.sourceLanguage}</label>
              <select id="sourceLocale" className="input" value={v.sourceLocale} onChange={(e) => { set("sourceLocale", e.target.value as LocaleKey); setTab(e.target.value as LocaleKey); }}>
                {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}
              </select>
            </div>
            <div className="flex items-end">
              <label className={`flex items-center gap-2 text-sm ${translationEnabled ? "" : "text-muted"}`}>
                <input type="checkbox" disabled={!translationEnabled} checked={v.autoTranslate} onChange={(e) => set("autoTranslate", e.target.checked)} /> {f.autoTranslate}
              </label>
            </div>
          </div>
          {!translationEnabled && <p className="mb-4 text-xs text-muted">{f.translateUnavailable}</p>}
          <div role="tablist" aria-label={f.translations} className="mb-3 flex gap-1 border-b border-sand">
            {LOCALES.map((l) => (
              <button key={l} type="button" role="tab" aria-selected={tab === l} onClick={() => setTab(l)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === l ? "border-charcoal font-medium" : "border-transparent text-muted"}`}>
                {LOCALE_NAMES[l]}{l === v.sourceLocale ? " *" : ""}{v.translations[l].title ? " ✓" : ""}
              </button>
            ))}
          </div>
          <div className="space-y-3" dir={tab === "ar" ? "rtl" : "ltr"}>
            <div>
              <label className="label" htmlFor="title">{f.title}</label>
              <input id="title" className="input" maxLength={150} value={tr.title} onChange={(e) => set("translations", { ...v.translations, [tab]: { ...tr, title: e.target.value } })} />
              {tab === v.sourceLocale && err("title") && <p className="mt-1 text-xs text-danger">{err("title")}</p>}
            </div>
            <div>
              <label className="label" htmlFor="description">{f.description}</label>
              <textarea id="description" className="input min-h-36" maxLength={5000} value={tr.description} onChange={(e) => set("translations", { ...v.translations, [tab]: { ...tr, description: e.target.value } })} />
              {tab === v.sourceLocale && err("description") && <p className="mt-1 text-xs text-danger">{err("description")}</p>}
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="categoryId">{f.category}</label>
              <select id="categoryId" className="input" value={v.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                {categories.map((c) => <option key={c.id} value={c.id}>{"— ".repeat(c.depth)}{c.name}</option>)}
              </select>
              {err("categoryId") && <p className="mt-1 text-xs text-danger">{err("categoryId")}</p>}
            </div>
            <fieldset>
              <legend className="label">{f.collections}</legend>
              <div className="flex flex-wrap gap-2">
                {collections.map((c) => {
                  const on = v.collectionIds.includes(c.id);
                  return <button key={c.id} type="button" aria-pressed={on} onClick={() => set("collectionIds", on ? v.collectionIds.filter((x) => x !== c.id) : [...v.collectionIds, c.id])}
                    className={`rounded-full border px-3 py-1 text-xs ${on ? "border-champagne bg-champagne-light" : "border-sand"}`}>{c.name}</button>;
                })}
              </div>
            </fieldset>
          </div>
        </section>

        {/* Photos */}
        <section className="card p-6">
          <h2 className="mb-1 font-display text-2xl">{f.images}</h2>
          <p className="mb-4 text-xs text-muted">{f.imagesHelp}</p>
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files); }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-champagne/50 bg-cream/40 px-4 py-8 text-center text-sm text-muted transition hover:border-champagne"
          >
            <span className="text-2xl" aria-hidden>⇪</span>
            <span>JPG · PNG · WebP — max 8 MB</span>
            {uploading > 0 && <span className="mt-2 text-charcoal">{dict.common.loading} ({uploading})</span>}
            <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ""; }} />
          </label>
          {err("images") && <p className="mt-2 text-xs text-danger">{err("images")}</p>}
          {v.images.length > 0 && v.images.length < 3 && <p className="mt-2 text-xs text-warning">{f.fewImages}</p>}
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {v.images.map((img, i) => (
              <li key={img.key} className={`overflow-hidden rounded-xl border ${v.mainImageIndex === i ? "border-champagne ring-2 ring-champagne/40" : "border-sand"}`}>
                <div className="relative aspect-square bg-cream"><Image src={img.url} alt="" fill sizes="200px" className="object-cover" /></div>
                <div className="flex items-center justify-between gap-1 p-1.5 text-xs">
                  <button type="button" className="btn-ghost px-1.5 py-1" onClick={() => moveImage(i, -1)} aria-label={f.moveUp} disabled={i === 0}>‹</button>
                  <button type="button" className={`rounded px-1.5 py-1 ${v.mainImageIndex === i ? "bg-champagne-light font-medium" : "hover:bg-sand"}`} onClick={() => set("mainImageIndex", i)}>{f.makeMain}</button>
                  <button type="button" className="btn-ghost px-1.5 py-1" onClick={() => moveImage(i, 1)} aria-label={f.moveDown} disabled={i === v.images.length - 1}>›</button>
                  <button type="button" className="px-1.5 py-1 text-danger" onClick={() => removeImage(i)} aria-label={dict.common.delete}>✕</button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Metal, weight & stones */}
        <section className="card p-6">
          <h2 className="mb-4 font-display text-2xl">{f.metal}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="metalId">{f.metal}</label>
              <select id="metalId" className="input" value={v.metalId} onChange={(e) => set("metalId", e.target.value)}>
                {metals.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              {err("metalId") && <p className="mt-1 text-xs text-danger">{err("metalId")}</p>}
            </div>
            <NumField id="totalWeight" label={f.totalWeight} value={v.totalWeight} onChange={(x) => setV((p) => ({ ...p, totalWeight: x, pricingWeight: p.pricingWeight === "" || p.pricingWeight === p.totalWeight ? x : p.pricingWeight }))} error={err("totalWeight")} />
            <NumField id="pricingWeight" label={f.pricingWeight} hint={f.pricingWeightHelp} value={v.pricingWeight} onChange={(x) => set("pricingWeight", x)} error={err("pricingWeight")} />
          </div>
          <h3 className="mb-2 mt-6 text-sm font-semibold">{f.stones}</h3>
          <div className="space-y-2">
            {v.stones.map((s, i) => {
              const upd = (patch: Partial<Stone>) => set("stones", v.stones.map((x, k) => (k === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-lg bg-cream/50 p-3 sm:grid-cols-[1.3fr_0.6fr_0.8fr_1.2fr_1fr_auto]">
                  <div><label className="label text-[11px]" htmlFor={`st-${i}`}>{f.stoneType}</label>
                    <select id={`st-${i}`} className="input" value={s.stoneTypeId} onChange={(e) => upd({ stoneTypeId: e.target.value })}>{stoneTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
                  <NumField id={`sq-${i}`} small label={f.stoneQuantity} value={s.quantity} onChange={(x) => upd({ quantity: x })} />
                  <NumField id={`sc-${i}`} small label={f.carat} value={s.caratWeight} onChange={(x) => upd({ caratWeight: x })} />
                  <div><label className="label text-[11px]" htmlFor={`scert-${i}`}>{f.certification}</label><input id={`scert-${i}`} className="input" maxLength={200} value={s.certification} onChange={(e) => upd({ certification: e.target.value })} /></div>
                  <NumField id={`sv-${i}`} small label={f.stoneValue} value={s.unitValue} onChange={(x) => upd({ unitValue: x })} />
                  <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => set("stones", v.stones.filter((_, k) => k !== i))} aria-label={dict.common.delete}>✕</button>
                </div>
              );
            })}
            {err("stones") && <p className="text-xs text-danger">{err("stones")}</p>}
            {stoneTypes.length > 0 && v.stones.length < 20 && (
              <button type="button" className="btn-outline btn-sm" onClick={() => set("stones", [...v.stones, { stoneTypeId: stoneTypes[0].id, quantity: "1", caratWeight: "", certification: "", unitValue: "0" }])}>+ {f.addStone}</button>
            )}
          </div>
        </section>

        {/* Pricing (private) */}
        <section className="card p-6">
          <h2 className="mb-1 font-display text-2xl">{f.pricing}</h2>
          <p className="mb-4 text-xs text-muted">{f.breakdown}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <NumField id="middlemanPerGram" label={f.middleman} value={v.middlemanPerGram} onChange={(x) => set("middlemanPerGram", x)} error={err("middlemanPerGram")} />
            <NumField id="otherCharges" label={f.otherCharges} value={v.otherCharges} onChange={(x) => set("otherCharges", x)} error={err("otherCharges")} />
          </div>
          <fieldset className="mt-5">
            <legend className="label">{f.marginSource}</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="radio" name="marginSource" checked={v.marginSource === "RULE"} onChange={() => set("marginSource", "RULE")} /> {f.useRule}</label>
              <label className="flex items-center gap-2"><input type="radio" name="marginSource" checked={v.marginSource === "CUSTOM"} onChange={() => set("marginSource", "CUSTOM")} /> {f.customMargin}</label>
            </div>
          </fieldset>
          <div className="mt-3">
            {v.marginSource === "RULE" ? (
              <div className="max-w-md">
                <label className="label" htmlFor="pricingRuleId">{f.rule}</label>
                <select id="pricingRuleId" className="input" value={v.pricingRuleId ?? ""} onChange={(e) => set("pricingRuleId", e.target.value || null)}>
                  <option value="">{dict.seller.pricingRules.default}{rules.find((r) => r.isDefault) ? ` (${rules.find((r) => r.isDefault)!.name})` : ` — ${dict.common.none}`}</option>
                  {rules.map((r) => <option key={r.id} value={r.id}>{r.name} · {dict.seller.margin[r.method as keyof typeof dict.seller.margin] as string}</option>)}
                </select>
                {err("pricingRuleId") && <p className="mt-1 text-xs text-danger">{err("pricingRuleId")}</p>}
              </div>
            ) : (
              <>
                <MarginEditor value={v.marginConfig} onChange={(c) => set("marginConfig", c)} categories={categories} metals={metals.map((m) => ({ id: m.code, name: m.name }))} idPrefix="pm" />
                {err("marginConfig") && <p className="mt-2 text-xs text-danger">{err("marginConfig")}</p>}
              </>
            )}
          </div>
          <div className="mt-6 rounded-xl border border-sand p-4">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={v.priceOverride !== null} onChange={(e) => set("priceOverride", e.target.checked ? (breakdown?.calculatedPrice ?? breakdown?.finalPrice ?? "") : null)} /> {f.override}
            </label>
            {v.priceOverride !== null && (
              <div className="mt-3 space-y-2">
                <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">{f.overrideWarning}</p>
                <div className="max-w-xs"><NumField id="priceOverride" label={f.overridePrice} value={v.priceOverride} onChange={(x) => set("priceOverride", x)} error={err("priceOverride")} /></div>
              </div>
            )}
          </div>
          {err("pricing") && <p className="mt-2 text-xs text-danger">{err("pricing")}</p>}
        </section>

        {/* Inventory & extras */}
        <section className="card p-6">
          <h2 className="mb-4 font-display text-2xl">{f.inventory}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumField id="quantityAvailable" label={f.quantity} value={v.quantityAvailable} onChange={(x) => set("quantityAvailable", x)} error={err("quantityAvailable")} integer />
            <div><label className="label" htmlFor="sku">{f.sku}</label><input id="sku" className="input" maxLength={60} dir="ltr" value={v.sku} onChange={(e) => set("sku", e.target.value)} /></div>
            <NumField id="lowStockThreshold" label={f.lowStock} value={v.lowStockThreshold} onChange={(x) => set("lowStockThreshold", x)} integer />
          </div>
          <div className="mt-4"><label className="label" htmlFor="videoUrl">{f.video}</label><input id="videoUrl" type="url" className="input" dir="ltr" placeholder="https://" value={v.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} />{err("videoUrl") && <p className="mt-1 text-xs text-danger">{err("videoUrl")}</p>}</div>
          <h3 className="mb-2 mt-5 text-sm font-semibold">{f.specs}</h3>
          <div className="space-y-2">
            {v.specs.map((s, i) => (
              <div key={i} className="grid grid-cols-[1fr_1.5fr_auto] gap-2">
                <input className="input" aria-label={f.specKey} placeholder={f.specKey} maxLength={60} value={s.key} onChange={(e) => set("specs", v.specs.map((x, k) => (k === i ? { ...x, key: e.target.value } : x)))} />
                <input className="input" aria-label={f.specValue} placeholder={f.specValue} maxLength={200} value={s.value} onChange={(e) => set("specs", v.specs.map((x, k) => (k === i ? { ...x, value: e.target.value } : x)))} />
                <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => set("specs", v.specs.filter((_, k) => k !== i))} aria-label={dict.common.delete}>✕</button>
              </div>
            ))}
            {v.specs.length < 20 && <button type="button" className="btn-outline btn-sm" onClick={() => set("specs", [...v.specs, { key: "", value: "" }])}>+ {f.addSpec}</button>}
          </div>
        </section>
      </div>

      {/* Sticky private price summary */}
      <aside className="xl:sticky xl:top-28 xl:self-start">
        <div className="card space-y-4 p-6">
          <p className="eyebrow">{f.calculatedPrice}</p>
          <p className="font-display text-4xl tabular-nums" aria-live="polite">
            {breakdown ? formatPrice(breakdown.finalPrice, locale) : "—"}
            {previewState === "loading" && <span className="ms-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-champagne border-t-transparent align-middle" aria-hidden />}
          </p>
          {previewState === "missing" && <p className="text-xs text-warning">{f.noMetalPrice}</p>}
          {previewState === "invalid" && <p className="text-xs text-danger">{dict.errors.validation}</p>}
          {breakdown && (
            <dl className="space-y-1.5 border-t border-sand pt-4 text-sm">
              <Row label={`${f.metalValue}${selectedMetal ? ` (${selectedMetal.name})` : ""}`} value={formatPrice(breakdown.metalValue, locale)} />
              <Row label={f.middlemanValue} value={formatPrice(breakdown.middlemanValue, locale)} />
              <Row label={f.stonesValue} value={formatPrice(breakdown.stonesValue, locale)} />
              <Row label={f.otherValue} value={formatPrice(breakdown.otherCharges, locale)} />
              <Row label={`${f.marginValue} · ${(dict.seller.margin as Record<string, unknown>)[breakdown.marginMethod] as string ?? breakdown.marginMethod}${breakdown.matchedRule ? ` (${breakdown.matchedRule})` : ""}`} value={formatPrice(breakdown.marginValue, locale)} />
              {breakdown.overridden && breakdown.calculatedPrice && <Row label={f.calculatedPrice} value={formatPrice(breakdown.calculatedPrice, locale)} muted />}
            </dl>
          )}
          <p className="text-[11px] text-muted">{f.breakdown}</p>
          <div className="flex flex-col gap-2 border-t border-sand pt-4">
            {status !== "PUBLISHED" && status !== "PENDING_REVIEW" && (
              <button type="button" className="btn-outline" disabled={saving || uploading > 0} onClick={() => submit(false)}>{f.saveDraft}</button>
            )}
            <button type="button" className="btn-primary" disabled={saving || uploading > 0 || !canPublish} onClick={() => submit(true)} title={canPublish ? undefined : dict.seller.products.cannotPublish}>
              {status === "PUBLISHED" ? dict.common.save : f.saveAndPublish}
            </button>
            {!canPublish && <p className="text-xs text-warning">{dict.seller.products.cannotPublish}</p>}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return <div className={`flex justify-between gap-3 ${muted ? "text-muted" : ""}`}><dt className="text-muted">{label}</dt><dd className="tabular-nums">{value}</dd></div>;
}

function NumField({ id, label, value, onChange, error, hint, small, integer }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string | null; hint?: string; small?: boolean; integer?: boolean }) {
  return (
    <div>
      <label className={`label ${small ? "text-[11px]" : ""}`} htmlFor={id}>{label}</label>
      <input id={id} className="input tabular-nums" inputMode={integer ? "numeric" : "decimal"} dir="ltr" value={value} onChange={(e) => onChange(e.target.value.replace(",", "."))} aria-invalid={!!error} />
      {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
