"use client";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { reviewDocumentAction, decideBoutiqueAction } from "@/app/actions/admin";

export function DocumentReview({ documentId, status }: { documentId: string; status: string }) {
  const { dict } = useI18n();
  const v = dict.admin.verify;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "ACCEPTED" && (
        <ActionForm action={reviewDocumentAction.bind(null, documentId, "ACCEPTED")}><SubmitButton className="btn-sm bg-success/10 text-success hover:bg-success/20 btn">{v.acceptDoc}</SubmitButton></ActionForm>
      )}
      {status !== "REJECTED" && (
        <ActionForm action={reviewDocumentAction.bind(null, documentId, "REJECTED")} className="flex items-center gap-1.5">
          <input name="notes" required maxLength={1000} placeholder={v.reason} aria-label={v.reason} className="input w-48 py-1 text-xs" />
          <SubmitButton className="btn-danger btn-sm">{v.rejectDoc}</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

const ALLOWED: Record<string, string[]> = {
  PENDING_VERIFICATION: ["APPROVE", "REQUEST_INFO", "REJECT"],
  INFO_REQUESTED: ["APPROVE", "REJECT"],
  APPROVED: ["SUSPEND"],
  SUSPENDED: ["REINSTATE"],
};

export function BoutiqueDecision({ boutiqueId, status, licenceAccepted }: { boutiqueId: string; status: string; licenceAccepted: boolean }) {
  const { dict } = useI18n();
  const v = dict.admin.verify;
  const actions = ALLOWED[status] ?? [];
  if (!actions.length) return <p className="text-sm text-muted">{dict.seller.status[status as keyof typeof dict.seller.status]}</p>;
  const label: Record<string, string> = { APPROVE: v.approve, REJECT: v.reject, REQUEST_INFO: v.requestInfo, SUSPEND: v.suspend, REINSTATE: v.reinstate };
  const cls: Record<string, string> = { APPROVE: "btn-gold", REINSTATE: "btn-primary", REQUEST_INFO: "btn-outline", REJECT: "btn-danger", SUSPEND: "btn-danger" };
  return (
    <ActionForm action={decideBoutiqueAction.bind(null, boutiqueId)} className="space-y-3">
      <div>
        <label className="label" htmlFor="reason">{v.reason}</label>
        <textarea id="reason" name="reason" maxLength={2000} className="input min-h-24" />
      </div>
      {actions.includes("APPROVE") && !licenceAccepted && <p className="text-xs text-warning">{v.licenceNotAccepted}</p>}
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <SubmitButton key={a} name="decision" value={a} className={cls[a]} confirmText={`${label[a]} ?`}>{label[a]}</SubmitButton>
        ))}
      </div>
    </ActionForm>
  );
}
