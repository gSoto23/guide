import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyReply, FastifyRequest } from "fastify";
import { from, mergeMap, type Observable } from "rxjs";
import { limitNetwork } from "../common/limit-network.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { ApiProblem } from "../common/problem.js";
import { EXAMPLE_STAY_ALLOWED } from "./example-stay.js";
import { sha256Hex } from "./guest-context.js";
import { GuestSessions } from "./sessions.service.js";

/** Methods that only read; every other method on a guest route is a write. */
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Requests per minute per network address on guest routes (feature 004 FR-053, research R17). */
const GUEST_REQUESTS_PER_MINUTE = 120;

/**
 * The hashed client network used for guest limits: the IPv4 address, or the IPv6 /64, so a client
 * can't take a fresh address inside its /64 for each request. The address itself is never stored.
 */
export function guestIpKey(request: FastifyRequest): string {
  return sha256Hex(`guest-ip:${limitNetwork(request.ip)}`);
}

/**
 * Every guest route: never indexed, no referrer (SEC-02), and a per-address limit so guides can't
 * be scraped or link values guessed at scale (FR-053). Cache headers default to `no-store` in the
 * global hook; only the public guide and media routes set their own.
 *
 * Spec 039 (the auditor's answer (b)): the one place that refuses the public example stay's guest
 * writes. A write from a device session on that stay answers 409 `example_stay` before its route
 * runs, unless the route is marked `@ExampleStayAllowed()`; a route added later is refused too.
 */
@Injectable()
export class GuestInterceptor implements NestInterceptor {
  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly sessions: GuestSessions,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    void reply.header("x-robots-tag", "noindex, nofollow");
    void reply.header("referrer-policy", "no-referrer");
    return from(this.admit(context, request)).pipe(mergeMap(() => next.handle()));
  }

  private async admit(context: ExecutionContext, request: FastifyRequest): Promise<void> {
    const limit = await this.rateLimit.consume(
      `guest:ip:${guestIpKey(request)}`,
      GUEST_REQUESTS_PER_MINUTE,
      60,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
    if (READS.has(request.method)) return;
    if (this.reflector.get<boolean>(EXAMPLE_STAY_ALLOWED, context.getHandler())) return;
    if (await this.sessions.onExampleStay(request.headers.cookie)) {
      throw new ApiProblem(409, "example_stay");
    }
  }
}
