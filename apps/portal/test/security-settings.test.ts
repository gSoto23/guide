import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { SecurityEventView } from "@guidesk/contracts";
import messages from "@guidesk/i18n/messages/es.json";
import { OpenSessions } from "../components/settings/open-sessions";
import { SecurityEventRow } from "../components/settings/security-event-row";
import { LoadFailedRow } from "../components/settings/setting-rows";
import { deviceName } from "../lib/device-name";

const words = {
  device: (browser: string, os: string) => `${browser} en ${os}`,
  browser: "Navegador",
  unknown: "Dispositivo desconocido",
};

const render = (element: React.ReactElement) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  );

const event = (userAgentFamily: string | null): SecurityEventView => ({
  id: "00000000-0000-4000-8000-000000000001",
  occurredAt: "2026-12-16T18:00:00.000Z",
  type: "signin.succeeded",
  outcome: "success",
  actor: null,
  approxLocation: null,
  userAgentFamily,
  metadata: {},
});

describe("a device's name (spec 036a FR-032, spec 038 FR-059)", () => {
  it("says the browser and system in the page's language", () => {
    expect(deviceName({ browser: "Chrome", os: "macOS" }, words)).toBe("Chrome en macOS");
    expect(deviceName({ browser: null, os: "Android" }, words)).toBe("Navegador en Android");
    expect(deviceName({ browser: "Edge", os: null }, words)).toBe("Edge");
    expect(deviceName({ browser: null, os: null }, words)).toBe("Dispositivo desconocido");
  });

  it("translates the security log's stored label", () => {
    const row = (family: string | null) =>
      render(
        createElement(SecurityEventRow, { locale: "es", event: event(family), withActor: false }),
      );
    expect(row("Chrome on Android")).toContain("Chrome en Android");
    expect(row("Chrome on Android")).not.toContain(" on ");
    expect(row("Browser on unknown OS")).toContain("Dispositivo desconocido");
    expect(row(null)).not.toContain("Dispositivo");
  });
});

describe("the lists of Seguridad (spec 038 FR-053)", () => {
  it("never show a title with nothing under it: it loads, or says why not", () => {
    const loading = render(
      createElement(OpenSessions, { locale: "es", onMessage: () => undefined }),
    );
    expect(loading).toContain("Sesiones abiertas");
    expect(loading).toContain("Cargando…");
    const failed = render(
      createElement(LoadFailedRow, {
        title: messages.security.sessionsFailed,
        onRetry: () => undefined,
      }),
    );
    expect(failed).toContain('role="alert"');
    expect(failed).toContain("No pudimos cargar tus sesiones abiertas.");
    expect(failed).toContain("Reintentar");
  });
});
