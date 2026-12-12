"use client";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { moderateReviewAction } from "@/app/actions/admin";

export function ReviewModeration({ reviewId, status }: { reviewId: string; status: string }) {
  const { dict } = useI18n();
  const a = dict.admin.reviews;
  return status === "HIDDEN" ? (
    <ActionForm action={moderateReviewAction.bind(null, reviewId, "PUBLISHED")}><SubmitButton className="btn-outline btn-sm">{a.publish}</SubmitButton></ActionForm>
  ) : (
    <ActionForm action={moderateReviewAction.bind(null, reviewId, "HIDDEN")} className="flex items-center gap-2">
      <input name="note" maxLength={500} className="input w-48 py-1 text-xs" placeholder={dict.admin.products.note} aria-label={dict.admin.products.note} />
      <SubmitButton className="btn-danger btn-sm">{a.hide}</SubmitButton>
    </ActionForm>
  );
}
