import { describe, expect, it } from "vitest";
import {
  emergencyReply,
  greetingReply,
  handoffChannelOf,
  holdingReply,
  NEEDS_HOST_REASONS,
  pointerReply,
} from "../../src/agent/index.js";

const REPLY_STYLES = [
  { language: "es", tone: "casual", platform: "mensajes de la plataforma de tu reserva" },
  { language: "es", tone: "formal", platform: "mensajes de la plataforma de su reserva" },
  { language: "en", tone: "casual", platform: "booking platform" },
] as const;

describe("assistant hand-off replies (spec 025 research R2)", () => {
  it("sends the guest to the booking platform's messages for every reason and style", () => {
    for (const reason of NEEDS_HOST_REASONS) {
      for (const { language, tone, platform } of REPLY_STYLES) {
        const text = holdingReply(language, reason, tone);
        expect(text).toContain(platform);
        expect(text).not.toMatch(/aquí|here|te responder|will reply|respondo/i);
      }
    }
  });

  it("puts the emergency number first in emergencies", () => {
    expect(holdingReply("es", "emergency")).toMatch(/^Si hay peligro, llama ya al número/);
    expect(holdingReply("es", "emergency", "formal")).toMatch(/^Si hay peligro, llame ya/);
    expect(holdingReply("en", "emergency")).toMatch(/^If anyone is in danger, call/);
  });

  it("never offers anything or asks for contact data", () => {
    for (const reason of NEEDS_HOST_REASONS) {
      for (const { language, tone } of REPLY_STYLES) {
        expect(holdingReply(language, reason, tone)).not.toMatch(
          /@|whatsapp|tel[eé]fono|phone number|email/i,
        );
      }
    }
  });

  it("names the section in pointers and the number in the emergency card", () => {
    expect(pointerReply("en", "Arrival")).toContain("“Arrival”");
    expect(pointerReply("es", null)).toContain("guía");
    expect(emergencyReply("es", "911")).toContain("911");
    expect(emergencyReply("en", null)).toContain("local emergency number");
    expect(greetingReply("en", "Casa Colibrí")).toContain("Casa Colibrí");
  });
});

describe("host display name (FR-003)", () => {
  it("names the host only after the workspace has a chosen name", async () => {
    const { hostDisplayName } = await import("../../src/tenancy.js");
    expect(hostDisplayName("Hospedajes Ana")).toBe("Hospedajes Ana");
    expect(hostDisplayName("Mi espacio de trabajo")).toBeNull();
    expect(hostDisplayName("Espacio de Ana")).toBeNull();
    expect(hostDisplayName("Ana's workspace")).toBeNull();
  });
});

describe("tone in fixed replies (feature 007 research R5)", () => {
  it("uses the casual texts by default", () => {
    expect(holdingReply("es", "not_confident")).toBe(
      "No encuentro esto en la guía. Escríbele a tu anfitrión por los mensajes de la plataforma de tu reserva.",
    );
    expect(holdingReply("es", "not_confident", "casual")).toBe(holdingReply("es", "not_confident"));
  });

  it("uses usted and no exclamations in formal Spanish", () => {
    for (const reason of NEEDS_HOST_REASONS) {
      const text = holdingReply("es", reason, "formal");
      expect(text).toContain("plataforma de su reserva");
      expect(text).not.toMatch(/\btu\b|\bte\b|puedes|llama ya|[!¡]/i);
    }
    expect(greetingReply("es", "Casa Colibrí", "formal")).not.toMatch(/[!¡]|Pregúntame/);
    expect(greetingReply("en", "Casa Colibrí", "formal")).not.toContain("!");
    expect(emergencyReply("es", "911", "formal")).toBe("Emergencia: llame ya al 911.");
  });
});

describe("channel-aware hand-offs (spec 026 T071, research R3)", () => {
  it("names Airbnb, Booking.com or Vrbo in every voice", () => {
    expect(holdingReply("es", "not_confident", "casual", "airbnb")).toBe(
      "No encuentro esto en la guía. Escríbele a tu anfitrión por Airbnb.",
    );
    expect(holdingReply("es", "money", "formal", "booking")).toBe(
      "Esto lo atiende su anfitrión personalmente. Escríbale a su anfitrión por Booking.com.",
    );
    expect(holdingReply("en", "limit", "casual", "vrbo")).toBe(
      "I can't take more questions right now. Please message your host on Vrbo.",
    );
    expect(holdingReply("es", "emergency", "casual", "airbnb")).toBe(
      "Si hay peligro, llama ya al número de emergencias. Escríbele también a tu anfitrión por Airbnb.",
    );
  });

  it("sends a direct stay to the host, and keeps the platform text without a stay", () => {
    expect(holdingReply("es", "complaint", "casual", "direct")).toBe(
      "Lamentamos la molestia. Escríbele a tu anfitrión.",
    );
    expect(holdingReply("es", "complaint", "formal", "direct")).toBe(
      "Lamentamos la molestia. Escríbale a su anfitrión.",
    );
    expect(holdingReply("en", "complaint", "casual", "direct")).toBe(
      "We're sorry about this. Please message your host directly.",
    );
    expect(holdingReply("es", "complaint", "casual", null)).toBe(
      "Lamentamos la molestia. Escríbele a tu anfitrión por los mensajes de la plataforma de tu reserva.",
    );
  });

  it("reads the channel from the stay's feed: other feeds and manual stays are direct", () => {
    expect(handoffChannelOf("airbnb")).toBe("airbnb");
    expect(handoffChannelOf("booking")).toBe("booking");
    expect(handoffChannelOf("vrbo")).toBe("vrbo");
    expect(handoffChannelOf("other")).toBe("direct");
    expect(handoffChannelOf(null)).toBe("direct");
  });
});
