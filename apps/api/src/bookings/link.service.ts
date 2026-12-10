import { hkdfSync } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { bookingIdFromToken, bookingLinkToken } from "@guidesk/domain/booking-link";
import { API_CONFIG, type ApiConfig } from "../config/config.js";

/** HKDF info for the booking link key (spec 030 research D1); changing it breaks open links. */
const LINK_KEY_INFO = "guidesk booking link v1";

/**
 * The booking link of the WhatsApp message, `{portal}/r/{token}` (spec 030 FR-011, research D1 and
 * D2). The key is derived from `BETTER_AUTH_SECRET` and never stored; a token that doesn't check
 * out gives null, and the caller answers 404 like a booking of another business.
 */
@Injectable()
export class BookingLinkService {
  private readonly key: Buffer;

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    this.key = Buffer.from(
      hkdfSync("sha256", config.BETTER_AUTH_SECRET, Buffer.alloc(0), LINK_KEY_INFO, 32),
    );
  }

  urlFor(bookingId: string): string {
    return new URL(
      `/r/${bookingLinkToken(bookingId, this.key)}`,
      this.config.PORTAL_URL,
    ).toString();
  }

  bookingIdOf(token: string): string | null {
    return bookingIdFromToken(token, this.key);
  }
}
