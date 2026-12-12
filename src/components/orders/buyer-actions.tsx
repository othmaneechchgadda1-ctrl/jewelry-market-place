"use client";
import { useState } from "react";
import { ActionForm, Field, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { buyerRequestAction, openDisputeAction, replyDisputeAction, createReviewAction } from "@/app/actions/shop";

export function RequestButton({ sellerOrderId, type }: { sellerOrderId: string; type: "CANCELLATION" | "RETURN" }) {
  const { dict } = useI18n();
  const o = dict.orders;
  const [open, setOpen] = useState(false);
  const label = type === "CANCELLATION" ? o.requestCancel : o.requestReturn;
  if (!open) return <button type="button" className="btn-outline btn-sm" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <ActionForm action={buyerRequestAction.bind(null, sellerOrderId, type)} successText={o.requestSent} className="w-full space-y-2">
      <Field label={o.requestReason} name="reason"><textarea id={`reason-${sellerOrderId}-${type}`} name="reason" required minLength={3} maxLength={1000} className="input min-h-20" /></Field>
      <div className="flex gap-2"><SubmitButton className="btn-primary btn-sm">{label}</SubmitButton><button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>{dict.common.cancel}</button></div>
    </ActionForm>
  );
}

export function ReviewForm({ orderItemId }: { orderItemId: string }) {
  const { dict } = useI18n();
  const r = dict.review;
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  if (!open) return <button type="button" className="btn-gold btn-sm" onClick={() => setOpen(true)}>{dict.orders.leaveReview}</button>;
  return (
    <ActionForm action={createReviewAction.bind(null, orderItemId)} successText={r.thanks} className="mt-3 w-full space-y-3 rounded-xl bg-cream/60 p-4">
      <fieldset>
        <legend className="label">{r.rating}</legend>
        <div className="flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer text-2xl leading-none" title={`${n}/5`}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <span className={n <= rating ? "text-champagne" : "text-sand"} aria-hidden>★</span><span className="sr-only">{n}/5</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={r.comment} name="comment"><textarea id={`comment-${orderItemId}`} name="comment" maxLength={2000} className="input min-h-24" /></Field>
      <Field label={r.photos} name="photos"><input id={`photos-${orderItemId}`} name="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" className="input" /></Field>
      <SubmitButton>{r.submit}</SubmitButton>
    </ActionForm>
  );
}

export function DisputeForm({ orderId, sellerOrders }: { orderId: string; sellerOrders: { id: string; name: string }[] }) {
  const { dict } = useI18n();
  const o = dict.orders;
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="link text-sm" onClick={() => setOpen(true)}>{o.openDispute}</button>;
  return (
    <ActionForm action={openDisputeAction.bind(null, orderId)} successText={o.disputeOpened} className="space-y-3">
      {sellerOrders.length > 1 && (
        <select name="sellerOrderId" className="input" aria-label={dict.nav.boutiques}>
          <option value="">{dict.common.all}</option>
          {sellerOrders.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      )}
      {sellerOrders.length === 1 && <input type="hidden" name="sellerOrderId" value={sellerOrders[0].id} />}
      <Field label={o.disputeSubject} name="subject"><input id="d-subject" name="subject" required minLength={3} maxLength={150} className="input" /></Field>
      <Field label={o.disputeMessage} name="message"><textarea id="d-message" name="message" required minLength={10} maxLength={5000} className="input min-h-28" /></Field>
      <SubmitButton>{dict.common.submit}</SubmitButton>
    </ActionForm>
  );
}

export function DisputeReply({ disputeId, admin }: { disputeId: string; admin?: boolean }) {
  const { dict } = useI18n();
  const a = dict.admin.disputes;
  return (
    <ActionForm action={replyDisputeAction.bind(null, disputeId)} resetOnSuccess className="space-y-2">
      <textarea name="body" maxLength={5000} className="input min-h-20" aria-label={a.reply} placeholder={a.reply} />
      {admin && (
        <div className="grid gap-2 sm:grid-cols-2">
          <select name="status" className="input" aria-label={dict.common.status} defaultValue="">
            <option value="">—</option>
            {(["IN_REVIEW", "RESOLVED", "CLOSED"] as const).map((s) => <option key={s} value={s}>{a.status[s]}</option>)}
          </select>
          <input name="resolution" maxLength={2000} className="input" placeholder={a.resolution} aria-label={a.resolution} />
        </div>
      )}
      <SubmitButton className="btn-outline btn-sm">{a.reply}</SubmitButton>
    </ActionForm>
  );
}
