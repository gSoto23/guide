/**
 * Typed client for the workspace-scoped routes of feature 002 (T031), over `apiFetch`. Every
 * route lives under `/api/v1/workspaces/{workspaceId}` (contracts/http-api.md).
 */
import { ApiError, apiFetch, type Problem } from "./api";

/** Houses per page of the list, in the browser and in the server's first read (spec 042). */
export const PROPERTY_PAGE = 100;

export function workspacePath(workspaceId: string, path: string): string {
  return `/api/v1/workspaces/${encodeURIComponent(workspaceId)}${path}`;
}

export interface WriteOptions {
  /** Sends an Idempotency-Key, so a retried creation does not create twice. */
  idempotent?: boolean;
  signal?: AbortSignal;
}

function idempotencyHeaders(options: WriteOptions): Record<string, string> {
  return options.idempotent ? { "idempotency-key": crypto.randomUUID() } : {};
}

/** Calls for one workspace. */
export function workspaceApi(workspaceId: string) {
  const url = (path: string) => workspacePath(workspaceId, path);
  return {
    get: <T>(path: string, signal?: AbortSignal) => apiFetch<T>(url(path), { signal }),
    post: <T>(path: string, body?: unknown, options: WriteOptions = {}) =>
      apiFetch<T>(url(path), {
        method: "POST",
        body: body ?? {},
        headers: idempotencyHeaders(options),
        signal: options.signal,
      }),
    put: <T>(path: string, body: unknown) => apiFetch<T>(url(path), { method: "PUT", body }),
    patch: <T>(path: string, body: unknown) => apiFetch<T>(url(path), { method: "PATCH", body }),
    delete: <T>(path: string, body?: unknown) =>
      apiFetch<T>(url(path), { method: "DELETE", ...(body !== undefined ? { body } : {}) }),
  };
}

export type WorkspaceApi = ReturnType<typeof workspaceApi>;

/** The problem of an API error, or null for anything else. */
export function problemOf(error: unknown): Problem | null {
  return error instanceof ApiError ? error.problem : null;
}

/** A number member of a problem body, such as `limit` in `plan_limit_reached`. */
export function problemNumber(problem: Problem | null, key: string): number | undefined {
  const value = problem?.[key];
  return typeof value === "number" ? value : undefined;
}

/** A string member of a problem body, such as `reason` in `feed_rejected`. */
export function problemString(problem: Problem | null, key: string): string | undefined {
  const value = problem?.[key];
  return typeof value === "string" ? value : undefined;
}

/**
 * The core facts' field errors in a create or edit problem: `validation_failed` names them, and
 * `unknown_district` (spec 026) belongs to the distrito. Null for any other problem.
 */
export function factsFieldErrors(problem: Problem | null): Record<string, string[]> | null {
  if (problem?.code === "validation_failed") return problem.fields ?? {};
  if (problem?.code === "unknown_district") return { districtCode: ["unknown_district"] };
  return null;
}

/**
 * The create and edit endpoints name the core facts (`addressLine1`, `city`…), while
 * `AddressFields` reads the house data names (`address.line1`, `address.city`…): the facts form
 * renames them so the errors show by the fields (FR-017).
 */
export function addressErrorsOfFacts(
  fields: Record<string, readonly string[]> | undefined,
): Record<string, readonly string[]> | undefined {
  if (!fields) return undefined;
  const names: Record<string, string> = {
    districtCode: "address.districtCode",
    addressLine1: "address.line1",
    addressUnit: "address.unit",
    city: "address.city",
    region: "address.region",
    postalCode: "address.postalCode",
  };
  return Object.fromEntries(
    Object.entries(fields).map(([name, codes]) => [names[name] ?? name, codes]),
  );
}
