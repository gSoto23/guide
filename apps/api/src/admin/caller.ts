import type { FastifyRequest } from "fastify";
import { ApiProblem } from "../common/problem.js";
import type { StaffCaller } from "./businesses.service.js";

/**
 * The session `AdminGuard` checked. Every admin route has the guard, so a request without one
 * never reaches a handler; if one did, it gets the signed-out answer instead of a crash.
 */
export function staffAuth(request: FastifyRequest): NonNullable<FastifyRequest["auth"]> {
  const auth = request.auth;
  if (!auth) throw new ApiProblem(401, "unauthenticated");
  return auth;
}

/** The signed-in staff member and their session. */
export function staffCaller(request: FastifyRequest): StaffCaller {
  const { user, session } = staffAuth(request);
  return { userId: user.id, sessionId: session.id };
}
