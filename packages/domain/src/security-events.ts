/** Security event catalog (spec 001 FR-030, data model §4). */
export const SECURITY_EVENT_TYPES = [
  "signin.succeeded",
  "signin.failed",
  "signin.locked",
  "signin.new_device",
  "passkey.added",
  "passkey.removed",
  "mfa.enrolled",
  "mfa.removed",
  "recovery_code.used",
  // Spec 038 FR-060: new recovery codes replaced the old ones. Never the codes.
  "recovery_codes.regenerated",
  "step_up.succeeded",
  "step_up.failed",
  "session.revoked",
  "sessions.revoked_all",
  "email.change_requested",
  "email.changed",
  "account.export_downloaded",
  "account.deletion_scheduled",
  "account.deletion_cancelled",
  "account.deleted",
  "invitation.sent",
  "invitation.resent",
  "invitation.accepted",
  "invitation.revoked",
  "invitation.accept_denied",
  "member.role_changed",
  "member.removed",
  "member.left",
  "ownership.transferred",
  "workspace.created",
  "workspace.deletion_scheduled",
  "workspace.restored",
  "workspace.purged",
  "access.cross_workspace_denied",
  "access.role_denied",
  // Spec 046: a support access called a workspace route not open to support.
  "access.support_denied",
  "restricted_value.reveal_denied",
  // Feature 002 (data model §5).
  "import.started",
  "import.finished",
  "calendar_feed.added",
  "calendar_feed.changed",
  "calendar_feed.removed",
  "stay.added_manually",
  "stay.changed_manually",
  "stay.cancelled_manually",
  "stay.guest_name_removed",
  // Feature 018: the host typed or changed the guest's name or number of guests.
  "stay.guest_details_changed",
  "property.removed",
  "property.restored",
  "property.purged",
  // Feature 003 (data model §6, research R19).
  "restricted_value.added",
  "restricted_value.changed",
  "restricted_value.deleted",
  "restricted_value.revealed",
  "restricted_value.reveal_limited",
  "restricted_value.made_public",
  "restricted_value.made_locked",
  // Spec 044 FR-B05: a protected field put in a house slot (gate, keybox, Wi-Fi password).
  "restricted_value.designated",
  "guide.published",
  "guide.unpublished",
  "guide.version_restored",
  "shared_block.published",
  "shared_block.deleted",
  // Spec 032b R4: sharing a block from a house, and the houses it reaches.
  "shared_block.shared",
  "shared_block.houses_changed",
  // Feature 004 (data model §5).
  "guide.property_link_regenerated",
  "guide.stay_link_copied",
  "guide.stay_link_regenerated",
  "guide.stay_link_revoked",
  // Spec 044 FR-C04: a guest's device got its stay link to share with the group. Never the link.
  "guide.stay_link_shared",
  // Spec 040 Part I (FR-I10): the house's TV link and its screens. Never the link or a cookie.
  "guide.tv_link_copied",
  "guide.tv_link_replaced",
  "guide.tv_pairing_opened",
  "guide.tv_screen_paired",
  "guide.tv_screen_removed",
  "guide.confirmation_changed",
  "guide.verification_locked",
  "restricted_value.guest_revealed",
  "restricted_value.exported",
  // Spec 031 (SEC-26): payout details, never the values.
  "payout_details.changed",
  // Feature 007 (research R10).
  "assistant.settings_changed",
  // Feature 006 (web push, kept by spec 025).
  "push.subscribed",
  "push.unsubscribed",
  // Feature 008 (data model).
  "extras.changed",
  "service_request.answered",
  // Feature 011 (data model); since spec 027 changed by staff in the admin portal (actor: staff).
  "workspace.plan_changed",
  // Feature 019 (data model): AI reply top-ups, also from the admin portal since spec 027.
  "workspace.ai_top_up_added",
  "workspace.ai_top_up_corrected",
  // Feature 014: a demo workspace was made. Nothing writes it since spec 039 removed the demo; it
  // stays so stored events still read (research R3).
  "workspace.demo_seeded",
  // Spec 027: the founder's command granted or removed the staff role (no actor). Spec 039: also
  // the master on «Usuarios» (the master is the actor), and the master's own command.
  "staff.granted",
  "staff.revoked",
  "staff.invited",
  "staff.invitation_removed",
  "staff.master_set",
  // Spec 046: a Guidesk administrator entered the workspace for support, and the access ended. The
  // reason stays on the access row; the owner's log shows the actor as «Guidesk».
  "support.access_opened",
  "support.access_ended",
  // Spec 034b: the account's card, the owner's plan changes and the monthly charge. Never a token.
  "billing.card_added",
  "billing.card_removed",
  "billing.card_save_refused",
  "billing.charge_changed",
  "property.plan_changed",
  // Spec 039: the owner bought packs of AI replies (simulated until a real charge exists).
  "billing.reply_pack_bought",
  // Spec 029: a business access opened the panel the first time; a route of a business the caller
  // has no access to.
  "business_access.activated",
  "access.cross_business_denied",
] as const;

export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];
export type SecurityEventOutcome = "success" | "failure" | "denied";

export interface SecurityEventInput {
  type: SecurityEventType;
  outcome: SecurityEventOutcome;
  actorUserId?: string | null;
  workspaceId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  ipHash?: string | null;
  approxLocation?: string | null;
  userAgentFamily?: string | null;
  /** Non-secret details only. Never codes, tokens, or passwords. */
  metadata?: Record<string, unknown>;
}

const FORBIDDEN_METADATA_KEYS = /(code|otp|token|secret|password|cookie)/i;

const IMPORT_COUNTS = ["kind", "total", "created", "updated", "needsDetails", "failed", "skipped"];
const STAY_DATES = ["stayId", "checkInDate", "checkoutDate"];
/** Locked-field events name the field and its kind, never the value (feature 003 R19). */
const LOCKED_FIELD = ["propertyId", "fieldId", "kind"];
const GUIDE_VERSION = ["propertyId", "versionNumber"];
const SHARED_BLOCK = ["sharedBlockId", "sectionKind", "guidesUpdated"];
/** Spec 032b R4: how many houses a shared block reaches; never their names. */
const SHARED_BLOCK_HOUSES = ["sharedBlockId", "sectionKind", "houses", "allProperties"];
/** Stay link events name the property and stay, never the link, token, or code (feature 004). */
const STAY_LINK = ["propertyId", "stayId"];

/**
 * Metadata allowed per feature 002 event (data model §5, T015). Feed events carry the channel,
 * never the link; stay events carry the stay and its dates, never the guest name; import events
 * carry counts, never row values. Events not listed here keep the general rule only.
 */
const METADATA_ALLOWLIST: Partial<Record<SecurityEventType, readonly string[]>> = {
  "import.started": IMPORT_COUNTS,
  "import.finished": IMPORT_COUNTS,
  "calendar_feed.added": ["channel"],
  "calendar_feed.changed": ["channel"],
  "calendar_feed.removed": ["channel"],
  "stay.added_manually": STAY_DATES,
  "stay.changed_manually": STAY_DATES,
  "stay.cancelled_manually": STAY_DATES,
  "stay.guest_name_removed": STAY_DATES,
  // Which fields changed (true flags), never the name itself (feature 018).
  "stay.guest_details_changed": ["stayId", "name", "count"],
  "payout_details.changed": ["method", "created"],
  "property.removed": [],
  "property.restored": [],
  "property.purged": [],
  "restricted_value.added": LOCKED_FIELD,
  "restricted_value.changed": LOCKED_FIELD,
  "restricted_value.deleted": LOCKED_FIELD,
  "restricted_value.revealed": LOCKED_FIELD,
  "restricted_value.reveal_limited": ["propertyId", "fieldId", "kind", "reveals"],
  "restricted_value.made_public": LOCKED_FIELD,
  "restricted_value.made_locked": LOCKED_FIELD,
  "restricted_value.designated": LOCKED_FIELD,
  "guide.published": GUIDE_VERSION,
  "guide.unpublished": GUIDE_VERSION,
  "guide.version_restored": GUIDE_VERSION,
  "shared_block.published": SHARED_BLOCK,
  "shared_block.deleted": SHARED_BLOCK,
  "shared_block.shared": SHARED_BLOCK_HOUSES,
  "shared_block.houses_changed": SHARED_BLOCK_HOUSES,
  "guide.property_link_regenerated": ["propertyId"],
  "guide.stay_link_copied": STAY_LINK,
  "guide.stay_link_regenerated": STAY_LINK,
  "guide.stay_link_revoked": STAY_LINK,
  "guide.stay_link_shared": STAY_LINK,
  "guide.tv_link_copied": ["propertyId"],
  "guide.tv_link_replaced": ["propertyId", "screens"],
  "guide.tv_pairing_opened": ["propertyId"],
  // Whether the pairing needed the window (C2) and the kind of screen; no address or device detail.
  "guide.tv_screen_paired": ["propertyId", "kind", "window"],
  "guide.tv_screen_removed": ["propertyId", "kind"],
  "guide.confirmation_changed": ["propertyId", "required"],
  "guide.verification_locked": ["propertyId", "stayId", "lockedMinutes", "lockouts"],
  // Guest reveals carry no actor, address, or device detail (feature 004 FR-032, SEC-20).
  "restricted_value.guest_revealed": [...LOCKED_FIELD, "stayId", "sessionId"],
  "restricted_value.exported": ["propertyId", "stayId", "fields", "language"],
  // One `true` flag per changed group, never the instruction text (feature 007 FR-015).
  "assistant.settings_changed": ["scope", "tone", "contacts", "instructions"],
  "push.subscribed": ["device"],
  "push.unsubscribed": ["device"],
  "extras.changed": ["propertyId", "action", "count"],
  "service_request.answered": ["propertyId", "requestId", "status"],
  // Spec 034a: active houses per plan after the change, the reply cap (a number or "plan") and the
  // plan for extra houses (or "none"); no names, prices or the staff note.
  "workspace.plan_changed": ["free", "pro", "business", "aiReplies", "extra"],
  // Counts and a date only; the staff note stays on the top-up row (feature 019).
  "workspace.ai_top_up_added": ["replies", "expiresOn"],
  "workspace.ai_top_up_corrected": ["from", "to"],
  // Counts only; never guest names, codes, or links (feature 014; history since spec 039).
  "workspace.demo_seeded": ["properties", "stays"],
  "billing.card_added": ["brand", "replaced"],
  "billing.card_removed": ["reason"],
  "billing.card_save_refused": ["reason"],
  "billing.charge_changed": ["month", "to", "cause"],
  "property.plan_changed": ["from", "to"],
  // Counts, the amount and the gateway only; never the card or the note.
  "billing.reply_pack_bought": ["packs", "replies", "amountCents", "expiresOn", "gateway"],
  // Nothing: the account is the event's target; the note stays off the log (spec 027).
  "staff.granted": [],
  "staff.revoked": [],
  // The invitation or the account is the target; never the email (spec 039).
  "staff.invited": [],
  "staff.invitation_removed": [],
  "staff.master_set": ["previousUserId"],
  "support.access_opened": ["supportAccessId"],
  "support.access_ended": ["supportAccessId", "endReason", "changed"],
  "access.support_denied": ["supportAccessId"],
  // The access is the target; the business and the role only, never the email (spec 029).
  "business_access.activated": ["businessId", "role"],
  "access.cross_business_denied": [],
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Short labels, numbers, booleans, and calendar dates; nothing that could carry free text. */
function isSafeValue(value: unknown): boolean {
  if (typeof value === "number" || typeof value === "boolean") return true;
  return typeof value === "string" && /^[A-Za-z0-9_.:-]{0,40}$/.test(value);
}

/**
 * Rejects metadata keys that suggest secrets, so they never reach the log (SEC-06). For feature
 * 002 events, only the allowlisted keys are accepted, with short plain values.
 */
export function assertSafeMetadata(
  metadata: Record<string, unknown> | undefined,
  type?: SecurityEventType,
): void {
  for (const key of Object.keys(metadata ?? {})) {
    if (FORBIDDEN_METADATA_KEYS.test(key)) {
      throw new Error(`Security event metadata must not contain secrets (key "${key}")`);
    }
  }
  // Spec 046 S3: every event written during a support access carries its id.
  if (metadata && "supportAccessId" in metadata && !UUID.test(String(metadata.supportAccessId))) {
    throw new Error(`Security event metadata "supportAccessId" must be an access id`);
  }
  const allowed = type ? METADATA_ALLOWLIST[type] : undefined;
  if (!allowed) return;
  for (const [key, value] of Object.entries(metadata ?? {})) {
    if (key === "supportAccessId") continue;
    if (!allowed.includes(key)) {
      throw new Error(`Security event ${type} must not carry metadata "${key}"`);
    }
    if (!isSafeValue(value)) {
      throw new Error(`Security event ${type} metadata "${key}" must be a short plain value`);
    }
  }
}
