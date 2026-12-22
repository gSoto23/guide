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
 * The stay of this device's stay-link session for a guide (AC-SEC-003), for the routes that need
 * the stay link: Benefits `me`, missing-purchase reports and bookings (spec 030).
 */
@Injectable()
export class GuestStays {
  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
  ) {}

  /**
   * A stay session that may see the guide now (spec 040 FR-H05): this house, its link active and
   * its window not closed. Anything else gets the same 404 as an unknown house.
   */
  async accessOf(
    publicId: string,
    cookieHeader: string | undefined,
  ): Promise<{ target: GuestTarget; stayRow: GuestStayRow }> {
    const target = await this.context.byPublicId(publicId);
    const device = await this.sessions.access(target, cookieHeader);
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

  /** 401 `no_session` without a guest cookie, 403 `not_stay_link` when it isn't a working stay link. */
  async stayOf(
    publicId: string,
    cookieHeader: string | undefined,
  ): Promise<{ target: GuestTarget; stayRow: GuestStayRow }> {
    const target = await this.context.byPublicId(publicId);
    if (!this.sessions.cookieValue(cookieHeader)) throw new ApiProblem(401, "no_session");
    const device = await this.sessions.device(target, cookieHeader);
    if (!device || device.context.link.status !== "active") {
      throw new ApiProblem(403, "not_stay_link");
    }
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
