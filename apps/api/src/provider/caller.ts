import type { FastifyRequest } from "fastify";
import { ApiProblem } from "../common/problem.js";
import type { ProviderAccess } from "./access.guard.js";

export interface ProviderCaller extends ProviderAccess {
  userId: string;
}

/** The signed-in person (any route under `/v1/provider`). */
export function providerUserId(request: FastifyRequest): string {
  const auth = request.auth;
  if (!auth) throw new ApiProblem(401, "unauthenticated");
  return auth.user.id;
}

/** The signed-in person's id, name and email, for `GET v1/provider/me` (spec 039). */
export function providerPerson(request: FastifyRequest): {
  id: string;
  name: string;
  email: string;
} {
  const auth = request.auth;
  if (!auth) throw new ApiProblem(401, "unauthenticated");
  return { id: auth.user.id, name: auth.user.name, email: auth.user.email };
}

/**
 * The person and the access `ProviderAccessGuard` found. Every business route has the guard, so a
 * request without one never reaches a handler; if one did, it gets 404 instead of a crash.
 */
export function providerCaller(request: FastifyRequest): ProviderCaller {
  const userId = providerUserId(request);
  const access = request.providerAccess;
  if (!access) throw new ApiProblem(404, "not_found");
  return { userId, ...access };
}
