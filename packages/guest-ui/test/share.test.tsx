import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import guestEn from "@guidesk/i18n/messages/guest.en.json";
import guestEs from "@guidesk/i18n/messages/guest.es.json";
import {
  createGuestTranslator,
  GuestViewContext,
  type GuestViewState,
  ShareGroup,
} from "../src/index.js";

/**
 * Spec 044 Part C (FR-C01, FR-C02, FR-C06): «Compartir con tu grupo». The guide draws the row hidden
 * for its script to show; the host's preview draws it inactive inside a stay and leaves it out on
 * the property link, as guests see it. Fictional data.
 */
const es = createGuestTranslator("es", guestEs);
const en = createGuestTranslator("en", guestEn);
const stay = {
  access: "stay" as const,
  propertyName: "Casa Prueba",
  share: { codeRequired: false },
};

const draw = (view: GuestViewState | null, guide = stay, t = es) =>
  renderToStaticMarkup(
    <GuestViewContext value={view}>
      <ShareGroup guide={guide} t={t} />
    </GuestViewContext>,
  );

describe("«Compartir con tu grupo» (spec 044 Part C)", () => {
  it("waits hidden on the guide for its script, with no link in the page", () => {
    const html = draw(null);
    expect(html).toContain('data-share-open="" aria-haspopup="dialog" hidden=""');
    expect(html).not.toContain("aria-disabled");
    expect(html).not.toContain("/s/");
    expect(html).toContain('data-share-title="Casa Prueba"');
  });

  it("shows inactive in the preview inside a stay, and not on the property link", () => {
    const days = {
      checkInDate: "2026-12-28",
      checkInTime: "15:00",
      checkoutDate: "2026-12-31",
      checkoutTime: "11:00",
    };
    const inside = draw({ state: "inside", stay: days });
    expect(inside).toContain('aria-disabled="true"');
    expect(inside).not.toMatch(/data-share-open=""[^>]*hidden/);
    expect(draw({ state: "public" })).toBe("");
  });

  it("isn't drawn for a session that may not share", () => {
    expect(draw(null, { ...stay, share: null } as never)).toBe("");
  });

  it("speaks of the discounts after the stay window, and never asks for the code there", () => {
    const html = draw(null, {
      ...stay,
      access: "benefits",
      share: { codeRequired: true },
    } as never);
    expect(html).toContain("Cada persona ve los descuentos en su celular");
    expect(html).toContain("con él usan tu código Guidesk");
    expect(html).not.toContain("Wi-Fi");
    expect(html).not.toContain("código de confirmación");
  });

  it("says the others will need the confirmation code, in both languages", () => {
    const required = { ...stay, share: { codeRequired: true } };
    expect(draw(null, required)).toContain("les pedirán el código de confirmación de la reserva");
    const html = draw(null, required, en);
    expect(html).toContain("Share with your group");
    expect(html).toContain("they&#x27;ll be asked for the booking&#x27;s confirmation code");
    // Spec 047 FR-C01: the founder's English.
    expect(html).toContain(
      "Only share this with people staying with you. It includes sensitive information such as the Wi-Fi password and door codes.",
    );
    expect(html).toContain(
      "Everyone gets the full guide on their phone, already linked to your booking. All purchases earn points toward the same total.",
    );
  });
});
