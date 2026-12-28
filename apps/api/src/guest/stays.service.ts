import { Injectable } from "@nestjs/common";
import { ApiProblem } from "../common/problem.js";
import { GuestContext, unavailable, type GuestTarget } from "./guest-context.js";
import { GuestSessions } from "./sessions.service.js";

/** The stay behind a stay-link session: its id and its days. */
export interface GuestStayRow {
  id: string;
  checkInDate: string;
  checkoutDate: string;
}

/**
 * The stay of this device's stay-link session for a guide (AC-SEC-003), for the Benefits routes
 * only: the list, a business, `me`, missing-purchase reports and bookings (spec 030). They use the
 * Benefits window (ADR-0017); every other guest route uses `GuestSessions.access`.
 */
@Injectable()
export class GuestStays {
  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
  ) {}

  /**
   * A stay session that may use Benefits now (founder 2026-12-27, ADR-0017): this house, its link
   * and stay active, and not past 30 days after checkout. Anything else gets the same 404 as an
   * unknown house.
   */
  async benefitsOf(
    publicId: string,
    cookieHeader: string | undefined,
  ): Promise<{ target: GuestTarget; stayRow: GuestStayRow }> {
    const target = await this.context.byPublicId(publicId);
    const device = await this.sessions.benefitsAccess(target, cookieHeader);
    if (!device) throw unavailable();
    const { stay } = device.context;
    return {
      target,
      stayRow: {
        id: device.stayId,
        checkInDate: stay.checkInDate,
        checkoutDate: stay.checkoutDate,
      },
    };
  }

  /**
   * The same Benefits gate as `benefitsOf`, with the answers `me`, missing-purchase reports and
   * bookings give: 401 `no_session` without a guest cookie, 403 `not_stay_link` when the session
   * may not use Benefits (link off, stay cancelled or hidden, or past 30 days after checkout).
   */
  async stayOf(
    publicId: string,
    cookieHeader: string | undefined,
  ): Promise<{ target: GuestTarget; stayRow: GuestStayRow }> {
    const target = await this.context.byPublicId(publicId);
    if (!this.sessions.cookieValue(cookieHeader)) throw new ApiProblem(401, "no_session");
    const device = await this.sessions.benefitsAccess(target, cookieHeader);
    if (!device) throw new ApiProblem(403, "not_stay_link");
    const { stay } = device.context;
    return {
      target,
      stayRow: {
        id: device.stayId,
        checkInDate: stay.checkInDate,
        checkoutDate: stay.checkoutDate,
      },
    };
  }
}
