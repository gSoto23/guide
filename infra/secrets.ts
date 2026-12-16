/**
 * Secrets stored by SST in AWS. Set each value through stdin, never as an argument:
 * `pnpm sst secret set <Name> --stage <stage> < file` (docs/operations/aws.md §4).
 * Values never live in the repository (constitution, Principle VI).
 */
import { stageConfig } from "./config";

export const betterAuthSecret = new sst.Secret("BetterAuthSecret");
export const googleClientId = new sst.Secret("GoogleClientId");
export const googleClientSecret = new sst.Secret("GoogleClientSecret");
/** Shared secret that only requests coming through CloudFront carry (research R7). */
export const edgeSharedSecret = new sst.Secret("EdgeSharedSecret");

/** Claude API key for listing extraction (feature 002, research R6). Only the worker uses it. */
export const anthropicApiKey = new sst.Secret("AnthropicApiKey");
/** Secret for calendar-link fingerprints, at least 32 characters (feature 002, T006). */
export const feedUrlPepper = new sst.Secret("FeedUrlPepper");
/**
 * Web push VAPID key pair, base64url (feature 006 research R7, SEC-20). Generate once per stage with
 * `npx web-push generate-vapid-keys`; rotating them drops every subscribed device.
 */
export const vapidPublicKey = new sst.Secret("VapidPublicKey");
export const vapidPrivateKey = new sst.Secret("VapidPrivateKey");
/**
 * Spec 026 (ADR-0011): the stage's Google Maps key for the guide's map frame and the portal's pin
 * picker. Public by design (it reaches browsers), so it is passed as plain environment to the
 * guide and the portal only, and the founder restricts it by referrer to the stage's hosts and to
 * the Maps Embed and Maps JavaScript APIs. Until the founder sets it, the placeholder keeps every
 * map surface on its no-key path (FR-027).
 */
export const googleMapsApiKey = new sst.Secret("GoogleMapsApiKey", "unset");

/**
 * Spec 034b: Tilopay's API user, password and key. They exist only on a stage that charges through
 * Tilopay, so the others deploy without them.
 */
export const tilopaySecrets =
  stageConfig.paymentsMode === "tilopay"
    ? {
        apiUser: new sst.Secret("TilopayApiUser"),
        apiPassword: new sst.Secret("TilopayApiPassword"),
        key: new sst.Secret("TilopayKey"),
      }
    : undefined;

export const allSecrets = [
  betterAuthSecret,
  googleClientId,
  googleClientSecret,
  edgeSharedSecret,
  anthropicApiKey,
  feedUrlPepper,
  vapidPublicKey,
  vapidPrivateKey,
  ...(tilopaySecrets ? Object.values(tilopaySecrets) : []),
];
