import { describe, expect, it } from "vitest";
import { renderChatLimitReached, renderChatNeedsHost } from "../src/chat/notices.js";

/** Chat alerts after spec 025 (research R3): the host replies on the booking platform. Fictional data. */
const portal = "https://app.guidesk.test";

function portalLinksOnly(body: string): boolean {
  const links = (body.match(/https?:\/\/[^\s"<]+/g) ?? []).filter(
    (link) => !link.startsWith("http://www.w3.org/"),
  );
  return links.every((link) => link.startsWith(`${portal}/`));
}

describe("chat.needs_host", () => {
  it.each(["es", "en"] as const)(
    "renders in %s with the platform hand-off and the unanswered link for unknown questions",
    async (locale) => {
      const email = await renderChatNeedsHost(locale, {
        propertyName: "Casa Colibrí",
        reason: "not_confident",
        stay: null,
        guestMessage: "¿Dónde puedo parquear el carro esta noche?" + "x".repeat(400),
        link: `${portal}/${locale}/analytics#unanswered`,
      });
      expect(email.subject).toContain("Casa Colibrí");
      for (const body of [email.html, email.text]) {
        expect(body).toContain("parquear");
        expect(body).toContain("analytics#unanswered");
        expect(body).toMatch(/booking platform|plataforma de su reserva/);
        expect(body).not.toMatch(/conversations|conversación|conversation page/i);
        expect(body).not.toContain("x".repeat(300));
        expect(portalLinksOnly(body)).toBe(true);
      }
    },
  );

  it("links other reasons to the property", async () => {
    const email = await renderChatNeedsHost("en", {
      propertyName: "Villa Mar",
      reason: "malfunction",
      stay: { checkInDate: "2026-12-10", checkoutDate: "2026-12-14" },
      guestMessage: "The AC is not working.",
      link: `${portal}/en/properties/p1`,
    });
    expect(email.text).toContain(`Property: ${portal}/en/properties/p1`);
    expect(email.text).toContain("2026-12-10 → 2026-12-14");
  });
});

describe("chat.limit_reached", () => {
  it.each(["es", "en"] as const)("renders in %s with the plan link", async (locale) => {
    const email = await renderChatLimitReached(locale, {
      propertyName: "Casa Colibrí",
      limit: 50,
      planLink: `${portal}/${locale}/settings/plan`,
    });
    for (const body of [email.html, email.text]) {
      expect(body).toContain(`/${locale}/settings/plan`);
      expect(body).not.toMatch(/conversations|conversación/i);
      expect(portalLinksOnly(body)).toBe(true);
    }
  });
});

describe("push texts (feature 006 T009)", () => {
  it("names the property and the reason only", async () => {
    const { renderPush } = await import("../src/chat/push.js");
    expect(
      renderPush("es", { kind: "needs_host", propertyName: "Casa Colibrí", reason: "emergency" }),
    ).toEqual({
      title: "Casa Colibrí",
      body: "Posible emergencia",
    });
    expect(renderPush("en", { kind: "test" }).body).toContain("Alerts are on");
  });
});
