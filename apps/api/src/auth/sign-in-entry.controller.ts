import { Body, Controller, HttpCode, Inject, Post, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { signInEntrySchema, type SignInEntryBody } from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { Public } from "./public.decorator.js";
import { providerSignInCookie } from "./sign-up-cookies.js";

/**
 * `POST /api/v1/sign-in-entry` (spec 029 FR-003, tasks F5): the sign-in form, on submit, says
 * whether it is the provider page or the host page, and gets the mark set or cleared. Binding the
 * mark to the submit means no page view or link prefetch moves it. Signed out by design; the
 * origin hook keeps it same-site, and it only changes the caller's own cookie.
 */
@Controller("v1/sign-in-entry")
export class SignInEntryController {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  @Public()
  @Post()
  @HttpCode(204)
  mark(
    @Body(new ZodValidationPipe(signInEntrySchema)) body: SignInEntryBody,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): void {
    const secure = this.config.PORTAL_URL.startsWith("https://");
    reply.header("set-cookie", providerSignInCookie(body.entry === "provider", secure));
  }
}
