"use client";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { replyMessageAction } from "@/app/actions/shop";

export function ReplyForm({ conversationId }: { conversationId: string }) {
  const { dict } = useI18n();
  return (
    <ActionForm action={replyMessageAction.bind(null, conversationId)} resetOnSuccess className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <textarea name="body" required maxLength={3000} className="input min-h-20 flex-1" aria-label={dict.account.reply} placeholder={dict.account.reply} />
      <SubmitButton>{dict.account.send}</SubmitButton>
    </ActionForm>
  );
}
