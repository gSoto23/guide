import { describeError } from "@guidesk/observability";
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
  Optional,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { ApiProblem, type ProblemBody, type ProblemCode } from "./problem.js";

const TITLES: Record<ProblemCode, string> = {
  unauthenticated: "Unauthenticated",
  forbidden: "Forbidden",
  step_up_required: "Re-authentication required",
  mfa_enrollment_required: "Second factor required",
  not_found: "Not found",
  support_access_closed: "Support access closed",
  support_value_required: "A new value is required",
  conflict: "Conflict",
  gone: "Gone",
  validation_failed: "Validation failed",
  rate_limited: "Too many requests",
  internal_error: "Internal error",
  already_member: "Already a member",
  already_invited: "Already invited",
  email_mismatch: "Email does not match the invitation",
  idempotency_conflict: "Idempotency key conflict",
  owner_must_transfer: "Transfer ownership first",
  target_not_admin: "The new owner must be an admin",
  target_mfa_required: "The new owner needs a second factor",
  owns_shared_workspace: "Owns a workspace with other members",
  email_in_use: "Email already in use",
  workspace_pending_deletion: "Workspace scheduled for deletion",
  plan_limit_reached: "Property limit reached",
  feed_limit_reached: "Calendar feed limit reached",
  duplicate_feed: "Calendar feed already added",
  refresh_too_soon: "Refreshed too recently",
  confirmation_mismatch: "The typed name does not match",
  feed_rejected: "Calendar link rejected",
  extraction_limit_reached: "Daily extraction limit reached",
  section_changed: "The section changed since you opened it",
  not_ready_to_publish: "The property's core facts are not confirmed",
  locked_field_referenced: "A published version uses this locked field",
  interview_active: "An interview is already in progress",
  section_limit: "Section limit reached",
  item_limit: "Media limit for this section reached",
  text_too_long: "The section is too long",
  invalid_document: "The content has unsupported formatting",
  benefit_required: "Say whether you get a benefit from this business",
  wifi_only: "Only the Wi-Fi password can be public",
  shared_block_limit: "Shared block limit reached",
  storage_limit_reached: "Media storage limit reached",
  invalid_media: "Invalid photo",
  media_not_ready: "Photo still processing",
  ai_limit_reached: "Daily AI limit reached",
  reveal_limit_reached: "Reveal limit reached",
  unavailable: "Guide not available",
  no_session: "No stay session",
  not_in_window: "Outside the stay window",
  verification_required: "Confirmation code required",
  invalid_code: "Wrong confirmation code",
  verification_locked: "Too many tries",
  guide_not_published: "Guide not published",
  stay_not_eligible: "Stay not eligible",
  message_too_long: "Message too long",
  chat_paused: "Chat paused",
  settings_changed: "Settings changed meanwhile",
  instructions_invalid: "Instructions can't be saved",
  tests_paused: "Too many tests",
  push_unavailable: "Push alerts aren't available",
  extra_changed: "The extra changed since you loaded it",
  not_waiting: "The request isn't waiting any more",
  not_confirmed: "The request isn't confirmed",
  not_requestable: "Requests aren't available for this stay now",
  rule_failed: "The request doesn't meet the extra's rules",
  duplicate: "You just made the same request",
  too_many_requests: "Too many requests for this stay",
  version_conflict: "Someone else saved this first",
  unknown_district: "That distrito isn't on the list",
  link_not_understood: "That link has no location we can read",
  link_without_point: "That link names a place but carries no exact point",
  channel_unavailable: "The host doesn't take requests that way",
  passkey_required: "The admin portal needs a passkey",
  invalid_transition: "That status change is not allowed",
  offer_changed: "The offer changed since you opened it",
  offer_started: "This offer version already started",
  access_exists: "This email already has access to the business",
  access_not_pending: "This access is no longer pending",
  master_required: "Only the master administrator can do this",
  already_admin: "That email is already an administrator",
  master_protected: "The master administrator can't be removed",
  too_many_images: "Photo limit for this business reached",
  shop_out: "The shop is out of the network",
  plan_changed: "The plan changed meanwhile",
  free_limit_reached: "Free limit reached",
  already_queued: "Already waiting to run",
  ai_help_limit_reached: "Monthly AI help for this property used up",
  not_stay_link: "This needs the stay link",
  code_not_valid: "The Benefits code isn't valid now",
  report_limit: "Too many reports for this code",
  access_locked: "This access is locked for a while",
  business_paused: "This business is paused",
  business_out: "This business is out of the network",
  already_registered: "A purchase is already registered for this validation",
  validation_not_valid: "The validation is not valid",
  validation_expired: "The validation is more than 24 hours old",
  no_offer: "This business has no offer yet",
  correction_closed: "The correction window is closed",
  purchase_cancelled: "The purchase was cancelled",
  not_a_shop: "This business does not redeem points",
  not_enough_points: "Not enough points",
  already_redeemed: "This validation was already redeemed",
  souvenir_unavailable: "A souvenir is not available",
  date_outside_code: "The date is outside the code's days",
  closed_then: "The business is closed then",
  too_soon: "The time is less than 30 minutes away",
  already_answered: "The booking was already answered",
  too_late: "The booking's time has passed",
  not_over: "The booking's time has not passed yet",
  code_ended: "The booking can no longer be registered",
  already_paid: "The statement is already paid",
  not_paid: "The statement has no payment to undo",
  invalid_paid_on: "The payment date is outside the statement's month and today",
  payout_depends: "A host payout depends on this payment",
  invalid_iban: "The IBAN is not a valid Costa Rica IBAN",
  invalid_sinpe: "The SINPE Móvil number is not valid",
  invalid_holder: "The holder's name or ID is not valid",
  details_not_needed: "This host has no payout waiting for payout details",
  details_requested_recently: "Payout details were requested from this host in the last 7 days",
  no_ready_payouts: "No host is ready to be paid",
  batch_not_pending: "The payout batch is already closed",
  invalid_payout_selection: "A payout is not part of this batch",
  already_resolved: "This question was already answered or discarded",
  contains_access_code: "The answer contains what looks like an access code",
  section_gone: "That part of the guide no longer exists",
  fixed_block: "«Bienvenida y check-in» stays first and cannot be hidden, deleted or shared",
  not_shareable: "This block cannot be shared",
  already_reviewed: "Another staff member already reviewed this",
  not_paused: "This business is not paused",
  no_recipients: "This business has no owner to write to",
  total_changed: "The purchase's total changed since you opened it",
  same_total: "The new total is the same as the current one",
  already_reversed: "Another staff member already reversed this redemption",
  card_required: "A paid plan needs a card",
  card_in_use: "The account still needs its card",
  payments_unavailable: "The payment gateway is not answering",
  charge_not_open: "This month can't be charged or waived now",
  month_too_soon: "The first month must start at least 30 days from today",
  packs_unavailable: "Reply packs can't be bought here yet",
  example_stay: "Not on the public example stay",
};

const CODE_BY_STATUS: Record<number, ProblemCode> = {
  400: "validation_failed",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  410: "gone",
  422: "validation_failed",
  429: "rate_limited",
};

/**
 * True for a database refusal caused by row-level security or missing grants (SQLSTATE 42501),
 * for example an insert into another workspace. Such a row is "not there" for the caller.
 */
function isRlsDenial(exception: unknown): boolean {
  const e = exception as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "42501" || e?.cause?.code === "42501";
}

export function toProblem(exception: unknown): ProblemBody {
  if (isRlsDenial(exception)) {
    // Never confirm that another workspace's row exists (AC-SEC-004, T084).
    return {
      type: "https://guidesk.app/problems/not_found",
      title: TITLES.not_found,
      status: 404,
      code: "not_found",
    };
  }
  if (exception instanceof ApiProblem) {
    const status = exception.getStatus();
    const { details, retryAfterSeconds: _retryAfter, ...extra } = exception.extra;
    return {
      // Details first, so they can never replace the standard members.
      ...details,
      type: `https://guidesk.app/problems/${exception.code}`,
      title: TITLES[exception.code],
      status,
      code: exception.code,
      // No detail when none was given, so every 404 has the same body (AC-SEC-004, T103).
      ...(exception.message !== exception.code ? { detail: exception.message } : {}),
      ...extra,
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const code = CODE_BY_STATUS[status] ?? (status >= 500 ? "internal_error" : "validation_failed");
    return { type: `https://guidesk.app/problems/${code}`, title: TITLES[code], status, code };
  }
  // Never leak internal details (stack traces, SQL) to clients.
  return {
    type: "https://guidesk.app/problems/internal_error",
    title: TITLES.internal_error,
    status: 500,
    code: "internal_error",
  };
}

/** Renders every error as application/problem+json (T021). */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger("ProblemFilter");

  constructor(@Optional() private readonly securityLog?: SecurityLogService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const problem = toProblem(exception);
    if (problem.status >= 500) {
      this.logger.error(describeError(exception));
    }
    if (isRlsDenial(exception)) {
      void this.recordDenial(host.switchToHttp().getRequest<FastifyRequest>());
    }
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const retryAfter =
      exception instanceof ApiProblem ? exception.extra.retryAfterSeconds : undefined;
    if (retryAfter !== undefined) void reply.header("retry-after", String(Math.ceil(retryAfter)));
    void reply
      .status(problem.status)
      .header("content-type", "application/problem+json")
      .send(problem);
  }

  /** The database refused a row in the request's context: log it as a cross-workspace attempt. */
  private async recordDenial(request: FastifyRequest): Promise<void> {
    const params = (request.params ?? {}) as Record<string, string | undefined>;
    await this.securityLog?.record({
      type: "access.cross_workspace_denied",
      outcome: "denied",
      actorUserId: request.auth?.user.id ?? null,
      workspaceId: params.workspaceId ?? null,
      metadata: {
        route: `${request.method} ${request.routeOptions.url ?? ""}`,
        source: "database",
      },
    });
  }
}
