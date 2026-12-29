import { HttpException } from "@nestjs/common";

/** Stable error codes from contracts/http-api.md (Common errors). */
export type ProblemCode =
  | "unauthenticated"
  | "forbidden"
  | "step_up_required"
  | "mfa_enrollment_required"
  | "not_found"
  // Spec 046 FR-C33: staff only, a workspace route with no open support access.
  | "support_access_closed"
  | "support_value_required"
  | "conflict"
  | "gone"
  | "validation_failed"
  | "rate_limited"
  | "internal_error"
  | "already_member"
  | "already_invited"
  | "email_mismatch"
  | "idempotency_conflict"
  | "owner_must_transfer"
  | "target_not_admin"
  | "target_mfa_required"
  | "owns_shared_workspace"
  | "email_in_use"
  | "workspace_pending_deletion"
  // Feature 002 (contracts/http-api.md, Feature-specific errors).
  | "plan_limit_reached"
  | "feed_limit_reached"
  | "duplicate_feed"
  | "refresh_too_soon"
  | "confirmation_mismatch"
  | "feed_rejected"
  | "extraction_limit_reached"
  // Feature 003 (contracts/http-api.md).
  | "section_changed"
  | "not_ready_to_publish"
  | "locked_field_referenced"
  | "interview_active"
  | "section_limit"
  | "item_limit"
  | "text_too_long"
  | "invalid_document"
  | "benefit_required"
  | "wifi_only"
  | "shared_block_limit"
  | "storage_limit_reached"
  // Feature 016: cover and extra photos.
  | "invalid_media"
  | "media_not_ready"
  | "ai_limit_reached"
  | "reveal_limit_reached"
  // Feature 004 (contracts/http-api.md).
  | "unavailable"
  | "no_session"
  | "not_in_window"
  | "verification_required"
  | "invalid_code"
  | "verification_locked"
  | "guide_not_published"
  | "stay_not_eligible"
  // Feature 005 (contracts/http-api.md).
  | "message_too_long"
  | "chat_paused"
  // Feature 007 (contracts/http-api.md).
  | "settings_changed"
  | "instructions_invalid"
  | "tests_paused"
  // Feature 006 (contracts/http-api.md).
  | "push_unavailable"
  // Feature 008 (contracts/http-api.md).
  | "extra_changed"
  | "not_waiting"
  | "not_confirmed"
  | "not_requestable"
  | "rule_failed"
  | "duplicate"
  | "too_many_requests"
  // Spec 026 (contracts/api.md).
  | "version_conflict"
  | "unknown_district"
  | "link_not_understood"
  // Spec 044 FR-B05: a Google Maps link that names a place but carries no point.
  | "link_without_point"
  | "channel_unavailable"
  // Spec 027 (contracts/api.md).
  | "passkey_required"
  | "invalid_transition"
  | "offer_changed"
  | "offer_started"
  | "access_exists"
  // Spec 045 «Reenviar correo».
  | "access_not_pending"
  // Spec 039 «Usuarios».
  | "master_required"
  | "already_admin"
  | "master_protected"
  | "too_many_images"
  | "shop_out"
  | "plan_changed"
  | "free_limit_reached"
  | "already_queued"
  | "ai_help_limit_reached"
  // Spec 028 (contracts/api.md).
  | "not_stay_link"
  | "code_not_valid"
  | "report_limit"
  // Spec 029 (contracts/provider-api.md).
  | "access_locked"
  | "business_paused"
  | "business_out"
  | "already_registered"
  | "validation_not_valid"
  | "validation_expired"
  | "no_offer"
  | "correction_closed"
  | "purchase_cancelled"
  | "not_a_shop"
  | "not_enough_points"
  | "already_redeemed"
  | "souvenir_unavailable"
  // Spec 030 (contracts/bookings-api.md).
  | "date_outside_code"
  | "closed_then"
  | "too_soon"
  | "already_answered"
  | "too_late"
  | "not_over"
  | "code_ended"
  // Spec 031 (contracts/money-api.md).
  | "already_paid"
  | "not_paid"
  | "invalid_paid_on"
  | "payout_depends"
  | "invalid_iban"
  | "invalid_sinpe"
  | "invalid_holder"
  | "details_not_needed"
  | "details_requested_recently"
  | "no_ready_payouts"
  | "batch_not_pending"
  | "invalid_payout_selection"
  // Spec 032a: Preguntas.
  | "already_resolved"
  | "contains_access_code"
  | "section_gone"
  // Spec 032b: the guide builder.
  | "fixed_block"
  | "not_shareable"
  // Spec 033 (contracts/admin-audit-api.md).
  | "already_reviewed"
  | "not_paused"
  | "no_recipients"
  // Spec 033b (contracts/staff-changes-api.md).
  | "total_changed"
  | "same_total"
  | "already_reversed"
  // Spec 034b (contracts/billing-api.md).
  | "card_required"
  | "card_in_use"
  | "payments_unavailable"
  | "charge_not_open"
  | "month_too_soon"
  // Spec 039: reply packs, sold only by the simulated gateway until real billing.
  | "packs_unavailable"
  // Spec 039 (design D5): the public example stay refuses what would reach a person or change it.
  | "example_stay";

/**
 * Extra members of a problem body, such as `{limit, used}` or `{reason}`. Plain values only, and
 * never a restricted value (AC-SEC-008).
 */
type ProblemDetails = Record<string, string | number | boolean | null | string[]>;

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: ProblemCode;
  detail?: string;
  fields?: Record<string, string[]>;
  methods?: string[];
  [extra: string]: unknown;
}

export interface ProblemExtra {
  fields?: Record<string, string[]>;
  methods?: string[];
  /** Spread into the body, for example `{limit, used}` for `plan_limit_reached`. */
  details?: ProblemDetails;
  /** Sent as the `Retry-After` header. */
  retryAfterSeconds?: number;
}

/** An application error rendered as application/problem+json (T021). */
export class ApiProblem extends HttpException {
  constructor(
    status: number,
    readonly code: ProblemCode,
    detail?: string,
    readonly extra: ProblemExtra = {},
  ) {
    super(detail ?? code, status);
  }
}
