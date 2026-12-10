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
