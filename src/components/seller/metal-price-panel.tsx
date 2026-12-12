"use client";
import { useState, useTransition } from "react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { fmt, formatPrice } from "@/i18n";
import { errorMessage } from "@/lib/errors-i18n";
import { Badge } from "@/components/ui/badges";

type Preview = { affected: number; skipped: number; rows: { id: string; title: string; status: string; oldPrice: string; newPrice: string; overridden: boolean }[] };
type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

/**
 * Boutique-wide metal price update: enter a price, preview every affected
 * product (old → new), then apply atomically with one click.
 */
export function MetalPricePanel({ current, preview, update, big }: {
  current: string | null;
  preview: (price: string) => Promise<ActionResult>;
  update: Action;
  big?: boolean;
}) {
  const { dict, locale } = useI18n();
  const g = dict.seller.gold;
  const [price, setPrice] = useState(current ?? "");
  const [data, setData] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const runPreview = () => start(async () => {
    setError(null);
    const r = await preview(price);
    if (r.ok) setData(r.data as Preview);
    else { setData(null); setError(errorMessage(dict, r.fieldErrors ? "validation" : r.error)); }
  });

  return (
    <div className="space-y-6">
      <ActionForm action={update} successText={big ? g.success : dict.seller.metals.updated} onSuccess={() => setData(null)}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <label htmlFor="price" className="label">{g.newPrice}</label>
            <input
              id="price" name="price" inputMode="decimal" required dir="ltr" value={price}
              onChange={(e) => { setPrice(e.target.value); setData(null); }}
              pattern="^\d{1,7}([.,]\d{1,2})?$"
              className={`input tabular-nums ${big ? "text-2xl font-semibold" : ""}`}
            />
          </div>
          <button type="button" className="btn-outline" disabled={pending || !price} onClick={runPreview}>{pending ? dict.common.loading : g.preview}</button>
          <SubmitButton className={big ? "btn-gold px-6 py-3 text-base tracking-wide" : "btn-primary"} confirmText={fmt(g.confirmText, { price })}>
            {big ? g.updateAll : dict.seller.metals.update}
          </SubmitButton>
        </div>
        <p className="mt-2 text-xs text-muted">{g.ordersUnaffected}</p>
      </ActionForm>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {data && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap gap-4 border-b border-sand bg-cream/50 px-4 py-3 text-sm">
            <strong>{g.previewTitle}</strong>
            <span>{fmt(g.affected, { count: data.affected })}</span>
            {data.skipped > 0 && <span className="text-warning">{fmt(g.skipped, { count: data.skipped })}</span>}
          </div>
          <div className="max-h-[28rem] overflow-auto">
            <table className="table">
              <thead><tr><th>{dict.seller.form.title}</th><th>{g.oldPrice}</th><th>{g.newPriceCol}</th><th>{g.diff}</th></tr></thead>
              <tbody>
                {data.rows.map((r) => {
                  const diff = Number(r.newPrice) - Number(r.oldPrice);
                  return (
                    <tr key={r.id}>
                      <td>{r.title} {r.overridden && <Badge tone="warning">{dict.seller.form.override}</Badge>}</td>
                      <td className="tabular-nums">{formatPrice(r.oldPrice, locale)}</td>
                      <td className="tabular-nums font-medium">{formatPrice(r.newPrice, locale)}</td>
                      <td className={`tabular-nums ${diff > 0 ? "text-success" : diff < 0 ? "text-danger" : "text-muted"}`} dir="ltr">{diff > 0 ? "+" : ""}{diff.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
