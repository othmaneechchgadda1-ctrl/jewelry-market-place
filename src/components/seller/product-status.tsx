"use client";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { productStatusAction } from "@/app/actions/seller";

export function ProductStatusButtons({ productId, status, canPublish, compact }: { productId: string; status: string; canPublish: boolean; compact?: boolean }) {
  const { dict } = useI18n();
  const p = dict.seller.products;
  const cls = compact ? "btn-ghost btn-sm" : "btn-outline btn-sm";
  if (status === "REMOVED") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {["DRAFT", "ARCHIVED", "REJECTED"].includes(status) && canPublish && (
        <ActionForm action={productStatusAction.bind(null, productId, "PUBLISH")}><SubmitButton className={compact ? "btn-ghost btn-sm text-success" : "btn-primary btn-sm"}>{p.publish}</SubmitButton></ActionForm>
      )}
      {["PUBLISHED", "PENDING_REVIEW"].includes(status) && (
        <ActionForm action={productStatusAction.bind(null, productId, "DRAFT")}><SubmitButton className={cls}>{p.unpublish}</SubmitButton></ActionForm>
      )}
      {status !== "ARCHIVED" && (
        <ActionForm action={productStatusAction.bind(null, productId, "ARCHIVED")}><SubmitButton className={cls}>{p.archive}</SubmitButton></ActionForm>
      )}
    </div>
  );
}
