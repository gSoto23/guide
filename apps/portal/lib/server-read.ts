import { cache } from "react";
import { headers } from "next/headers";
import {
  meResponseSchema,
  type GuideView,
  type HomeSummary,
  type MeResponse,
  type PropertyLimits,
  type PropertyList,
  type StartOptions,
} from "@guidesk/contracts";
import { PROPERTY_PAGE } from "./properties-api";
import type { ServerRead } from "./use-server-read";

/**
 * The first data of four host pages, read on the server with the request's own session, so the
 * page arrives drawn instead of as a skeleton (spec 042 FR-006). It reads only the API's GETs
 * below, from the configured address, keeps nothing past this request, and gives up at the
 * deadline: then the page loads in the browser as before.
 */
const DEADLINE_MS = 1000;
/** The session cookie, as the API names it over HTTPS and on this machine. Nothing else is sent. */
const SESSION_COOKIES = ["__Secure-guidesk.session_token", "guidesk.session_token"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The API's origin from configuration, never from the request: the rewrite target, else the portal. */
function apiOrigin(): string | null {
  for (const value of [process.env.API_PROXY_URL, process.env.PORTAL_URL]) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
    } catch {
      // Not an address: try the next one.
    }
  }
  return null;
}

/** The session cookie's own `name=value` pair, exactly as it arrived; never the rest of the header. */
export function sessionCookie(header: string | null): string | null {
  for (const name of SESSION_COOKIES) {
    const pair = header
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`));
    if (pair && pair.length > name.length + 1 && !/[\r\n]/.test(pair)) return pair;
  }
  return null;
}

/** One deadline for the whole request, so the layout's read and the page's together wait at most this. */
const deadline = cache(() => AbortSignal.timeout(DEADLINE_MS));

async function read(path: string): Promise<unknown> {
  const origin = apiOrigin();
  if (!origin) return null;
  const session = sessionCookie((await headers()).get("cookie"));
  if (!session) return null;
  try {
    const response = await fetch(new URL(path, origin), {
      method: "GET",
      headers: { cookie: session, accept: "application/json" },
      cache: "no-store",
      redirect: "manual",
      signal: deadline(),
    });
    if (response.status !== 200) return null;
    if (!response.headers.get("content-type")?.includes("application/json")) return null;
    return (await response.json()) as unknown;
  } catch {
    // Late, offline or refused: the browser loads the page as before. Nothing is logged.
    return null;
  }
}

/** `/me`, once per request for the layout and the page. */
export const serverMe = cache(async (): Promise<MeResponse | null> => {
  const parsed = meResponseSchema.safeParse(await read("/api/v1/me"));
  return parsed.success ? parsed.data : null;
});

/** The workspace the browser will show (as `useWorkspace`), if it can be read for. */
async function currentWorkspace(managersOnly = false): Promise<string | null> {
  const me = await serverMe();
  const membership = me?.memberships.find((m) => m.workspaceId === me.lastWorkspaceId);
  if (!membership || membership.status !== "active" || !UUID.test(membership.workspaceId)) {
    return null;
  }
  if (managersOnly && membership.role === "agent") return null;
  return membership.workspaceId;
}

async function workspaceRead<T>(
  path: (workspace: string) => string,
  managersOnly = false,
): Promise<ServerRead<T> | null> {
  const workspaceId = await currentWorkspace(managersOnly);
  if (!workspaceId) return null;
  const data = await read(`/api/v1/workspaces/${workspaceId}${path(workspaceId)}`);
  return data === null ? null : { workspaceId, data: data as T };
}

/** Inicio's summary (spec 032a US1). */
export function serverHome(locale: "es" | "en"): Promise<ServerRead<HomeSummary> | null> {
  return workspaceRead<HomeSummary>(() => `/home?lang=${locale}`);
}

/** Propiedades: the first page and the limits, only when one page holds every house. */
export async function serverProperties(): Promise<ServerRead<{
  items: PropertyList["items"];
  limits: PropertyLimits;
}> | null> {
  const [list, limits] = await Promise.all([
    workspaceRead<PropertyList>(() => `/properties?limit=${PROPERTY_PAGE}`),
    workspaceRead<PropertyLimits>(() => "/properties/limits"),
  ]);
  if (!list || !limits || list.data.nextCursor || list.workspaceId !== limits.workspaceId) {
    return null;
  }
  return { workspaceId: list.workspaceId, data: { items: list.data.items, limits: limits.data } };
}

/** «Agregar propiedad»'s options, for those who may add a house. */
export function serverStartOptions(): Promise<ServerRead<StartOptions> | null> {
  return workspaceRead<StartOptions>(() => "/properties/start-options", true);
}

/** A house's guide editor (spec 032b US1). */
export function serverGuide(propertyId: string): Promise<ServerRead<GuideView> | null> {
  if (!UUID.test(propertyId)) return Promise.resolve(null);
  return workspaceRead<GuideView>(() => `/properties/${propertyId}/guide`);
}
