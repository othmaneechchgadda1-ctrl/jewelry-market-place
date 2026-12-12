"use client";
import { ActionForm, Field, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { sellerOrderAction, resolveRequestAction } from "@/app/actions/seller";

/** Status-dependent fulfilment controls. The server re-validates every transition. */
export function SellerOrderControls({ sellerOrderId, status }: { sellerOrderId: string; status: string }) {
  const { dict } = useI18n();
  const s = dict.seller.orders;
  const action = sellerOrderAction.bind(null, sellerOrderId);
  const simple = (a: string, label: string, cls = "btn-primary") => (
    <ActionForm key={a} action={action} successText={s.updated}><input type="hidden" name="action" value={a} /><SubmitButton className={cls} confirmText={`${label} ?`}>{label}</SubmitButton></ActionForm>
  );
  const withReason = (a: string, label: string) => (
    <ActionForm key={a} action={action} successText={s.updated} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="action" value={a} />
      <div className="min-w-56 flex-1"><Field label={s.rejectReason} name="reason"><input id={`reason-${a}`} name="reason" required maxLength={1000} className="input" /></Field></div>
      <SubmitButton className="btn-danger">{label}</SubmitButton>
    </ActionForm>
  );
  return (
    <div className="space-y-4">
      {status === "PENDING" && <div className="flex flex-wrap gap-2">{simple("ACCEPT", s.accept, "btn-gold")}</div>}
      {status === "PENDING" && withReason("REJECT", s.reject)}
      {status === "ACCEPTED" && simple("PREPARE", s.markPreparing, "btn-outline")}
      {["ACCEPTED", "PREPARING"].includes(status) && (
        <ActionForm action={action} successText={s.updated} className="grid gap-3 rounded-xl border border-sand p-4 sm:grid-cols-3">
          <input type="hidden" name="action" value="SHIP" />
          <p className="font-medium sm:col-span-3">{s.shipmentDetails}</p>
          <Field label={s.carrier} name="carrier"><input id="carrier" name="carrier" required maxLength={80} className="input" placeholder="Amana, CTM, …" /></Field>
          <Field label={s.trackingNumber} name="trackingNumber"><input id="trackingNumber" name="trackingNumber" maxLength={80} className="input" dir="ltr" /></Field>
          <Field label={s.trackingUrl} name="trackingUrl"><input id="trackingUrl" name="trackingUrl" type="url" maxLength={500} className="input" dir="ltr" placeholder="https://" /></Field>
          <div className="sm:col-span-3"><SubmitButton>{s.markShipped}</SubmitButton></div>
        </ActionForm>
      )}
      {["ACCEPTED", "PREPARING"].includes(status) && withReason("CANCEL", dict.common.cancel)}
      {status === "SHIPPED" && <div className="flex flex-wrap gap-2">{simple("DELIVER", s.markDelivered, "btn-gold")}{simple("RETURN", s.markReturned, "btn-outline")}</div>}
      {status === "DELIVERED" && simple("RETURN", s.markReturned, "btn-outline")}
      {status === "RETURNED" && simple("REFUND", s.markRefunded, "btn-outline")}
    </div>
  );
}

export function ResolveRequest({ requestId }: { requestId: string }) {
  const { dict } = useI18n();
  const s = dict.seller.orders;
  return (
    <ActionForm action={resolveRequestAction.bind(null, requestId)} successText={s.updated} className="flex flex-wrap items-end gap-2">
      <div className="min-w-56 flex-1"><Field label={s.response} name="response"><input id={`resp-${requestId}`} name="response" maxLength={1000} className="input" /></Field></div>
      <SubmitButton name="decision" value="APPROVE" className="btn-primary btn-sm">{s.approve}</SubmitButton>
      <SubmitButton name="decision" value="REJECT" className="btn-outline btn-sm">{s.decline}</SubmitButton>
    </ActionForm>
  );
}
