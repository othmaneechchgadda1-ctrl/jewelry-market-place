"use client";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { respondReviewAction } from "@/app/actions/seller";

export function ReviewResponseForm({ reviewId, current }: { reviewId: string; current: string | null }) {
  const { dict } = useI18n();
  return (
    <ActionForm action={respondReviewAction.bind(null, reviewId)} successText={dict.seller.reviews.responded} className="mt-3 space-y-2">
      <textarea name="response" required maxLength={1500} defaultValue={current ?? ""} className="input min-h-20" aria-label={dict.seller.reviews.respond} placeholder={dict.seller.reviews.respond} />
      <SubmitButton className="btn-outline btn-sm">{dict.seller.reviews.respond}</SubmitButton>
    </ActionForm>
  );
}
