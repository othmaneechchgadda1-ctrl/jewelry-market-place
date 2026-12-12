import type { Dictionary } from "@/i18n/dictionaries/en";
import { fmt } from "@/i18n";

/** Map an error code (from server) to a translated message. */
export function errorMessage(dict: Dictionary, code?: string, vars: Record<string, string | number> = {}): string {
  if (!code) return dict.errors.generic;
  const map: Record<string, string | undefined> = {
    validation: dict.errors.validation,
    invalid_credentials: dict.auth.invalidCredentials,
    email_taken: dict.auth.emailTaken,
    account_suspended: dict.auth.suspended,
    rate_limited: dict.auth.tooManyAttempts,
    invalid_token: dict.auth.invalidToken,
    weak_password: dict.auth.passwordRule,
    forbidden: dict.errors.forbidden,
    unauthenticated: dict.errors.forbidden,
    insufficient_role: dict.errors.forbidden,
    not_found: dict.errors.notFound,
    file_type_not_allowed: dict.errors.fileType,
    file_too_large: dict.errors.fileSize,
    price_changed: dict.errors.priceChanged,
    boutique_not_approved: dict.errors.notVerified,
    invalid_transition: dict.errors.invalidTransition,
    missing_licence: dict.seller.register.missingLicence,
    missing_identity: dict.seller.register.missingIdentity,
    metal_price_missing: dict.seller.form?.noMetalPrice,
    reason_required: dict.admin.verify?.reasonRequired ?? dict.errors.validation,
    licence_not_accepted: dict.admin.verify?.licenceNotAccepted,
    already_reviewed: dict.review.alreadyReviewed,
    not_eligible: dict.review.notEligible,
    gold_purity_not_allowed: dict.errors.goldPurity,
    item_not_found: dict.errors.itemNotFound,
    weights_must_sum_100: dict.errors.weightsSum,
    internal_link_only: dict.errors.internalLink,
    invalid_percent: dict.errors.invalidPercent,
    ...((dict.seller.margin?.errors ?? {}) as Record<string, string>),
  };
  if (code === "out_of_stock") return fmt(dict.errors.outOfStock, vars);
  return map[code] ?? dict.errors.generic;
}
