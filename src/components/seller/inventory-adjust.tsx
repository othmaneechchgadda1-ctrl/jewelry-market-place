"use client";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { adjustInventoryAction } from "@/app/actions/seller";

export function InventoryAdjust({ productId }: { productId: string }) {
  const { dict } = useI18n();
  const i = dict.seller.inventory;
  return (
    <ActionForm action={adjustInventoryAction.bind(null, productId)} resetOnSuccess successText={i.adjusted} className="flex flex-wrap items-center gap-1.5">
      <input name="delta" type="number" step={1} required className="input w-20 py-1 text-sm tabular-nums" aria-label={i.delta} placeholder="±" dir="ltr" />
      <input name="reason" maxLength={300} className="input w-36 py-1 text-sm" aria-label={i.reason} placeholder={i.reason} />
      <SubmitButton className="btn-outline btn-sm">{i.adjust}</SubmitButton>
    </ActionForm>
  );
}
