"use client";
import { createContext, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useI18n } from "@/components/providers";
import { errorMessage } from "@/lib/errors-i18n";
import { fmt } from "@/i18n";

export type ActionResult = { ok: boolean; error?: string; fieldErrors?: Record<string, string[]>; message?: string; data?: unknown; nonce?: number };
type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

const FieldErrorsCtx = createContext<Record<string, string[]> | undefined>(undefined);

/**
 * Progressive-enhancement form bound to a server action. Shows translated
 * errors and success messages; field errors are exposed to <FieldError name>.
 */
export function ActionForm({
  action, children, className, successText, resetOnSuccess, onSuccess, id, encType,
}: {
  action: Action; children: ReactNode; className?: string; successText?: string; resetOnSuccess?: boolean;
  onSuccess?: (r: ActionResult) => void; id?: string; encType?: string;
}) {
  const { dict } = useI18n();
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.nonce]);
  const data = (state?.data ?? {}) as Record<string, string | number>;
  return (
    <FieldErrorsCtx.Provider value={state?.fieldErrors}>
      <form ref={ref} action={formAction} className={className} id={id} encType={encType} noValidate={false}>
        {state && !state.ok && (
          <p role="alert" className="mb-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
            {errorMessage(dict, state.error, typeof data === "object" ? data : {})}
          </p>
        )}
        {state?.ok && (successText || state.message) && (
          <p role="status" className="mb-3 rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-sm text-success">
            {fmt(successText ?? state.message ?? "", typeof data === "object" ? data : {})}
          </p>
        )}
        {children}
      </form>
    </FieldErrorsCtx.Provider>
  );
}

export function FieldError({ name }: { name: string }) {
  const errs = useContext(FieldErrorsCtx);
  const { dict } = useI18n();
  const list = errs?.[name];
  if (!list?.length) return null;
  const text = list.map((c) => {
    const m = errorMessage(dict, c);
    return m === dict.errors.generic ? dict.errors.validation : m;
  });
  return <p className="mt-1 text-xs text-danger">{[...new Set(text)].join(" ")}</p>;
}

export function SubmitButton({ children, className = "btn-primary", name, value, formAction, confirmText }: {
  children: ReactNode; className?: string; name?: string; value?: string; formAction?: (fd: FormData) => void; confirmText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      name={name}
      value={value}
      formAction={formAction}
      onClick={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
      aria-busy={pending}
    >
      {pending ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Field({ label, name, children, hint }: { label: string; name: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={name} className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}
