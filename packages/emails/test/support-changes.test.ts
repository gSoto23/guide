import { describe, expect, it } from "vitest";
import { renderSupportChanges } from "../src/index.js";

/** Spec 046 FR-C07: the owner's email after a support access that changed something. */
describe("the support changes email", () => {
  const details = {
    date: "28 de diciembre de 2026",
    start: "10:05",
    end: "10:40",
    reason: "El dueño pidió cambiar el código del portón",
    houses: ["Casa Ceiba", "Casa Guarumo"],
    shared: false,
    securityLogUrl: "https://portal.example.test/es/settings/security-log",
  };

  it("says when, why and which houses, with «Ver el historial de seguridad»", async () => {
    const email = await renderSupportChanges("es", details);
    expect(email.subject).toBe("Guidesk hizo cambios en tu cuenta");
    expect(email.text).toContain(
      "El equipo de Guidesk entró a tu cuenta el 28 de diciembre de 2026, de 10:05 a 10:40, para darte soporte. Motivo: «El dueño pidió cambiar el código del portón».",
    );
    expect(email.text).toContain("Casas con cambios: Casa Ceiba y Casa Guarumo.");
    expect(email.text).not.toContain("bloques compartidos");
    expect(email.text).toContain("Ver el historial de seguridad");
    expect(email.html).toContain(`href="${details.securityLogUrl}"`);
  });

  it("names the shared blocks when they changed, and speaks English", async () => {
    const shared = await renderSupportChanges("es", { ...details, houses: [], shared: true });
    expect(shared.text).toContain("Cambios en los bloques compartidos.");
    expect(shared.text).not.toContain("Casas con cambios");
    const both = await renderSupportChanges("es", {
      ...details,
      houses: ["Casa Ceiba"],
      shared: true,
    });
    expect(both.text).toContain(
      "Casas con cambios: Casa Ceiba. Cambios en los bloques compartidos.",
    );
    const english = await renderSupportChanges("en", {
      ...details,
      date: "December 28, 2026",
      start: "10:05 AM",
      end: "10:40 AM",
      reason: "Fix the Wi-Fi",
      securityLogUrl: "https://portal.example.test/en/settings/security-log",
    });
    expect(english.subject).toBe("Guidesk made changes to your account");
    expect(english.text).toContain("Reason: “Fix the Wi-Fi”.");
    expect(english.text).toContain("Houses with changes: Casa Ceiba and Casa Guarumo.");
    expect(english.text).toContain("See the security log");
  });

  it("escapes the reason, which a staff member typed", async () => {
    const email = await renderSupportChanges("es", { ...details, reason: "<b>urgente</b>" });
    expect(email.html).not.toContain("<b>urgente</b>");
    expect(email.html).toContain("&lt;b&gt;urgente&lt;/b&gt;");
  });
});
