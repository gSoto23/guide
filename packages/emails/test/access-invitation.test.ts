import { describe, expect, it } from "vitest";
import { renderAccessInvitation } from "../src/index.js";

/** Spec 045 FR-D01, FR-D02: the business access email, as the founder's design of 2026-12-28. */
describe("the business access email", () => {
  const signInUrl = "https://portal.example.test/es/provider/sign-in";

  it("names the business, the role in bold and what it does, with «Entrar al panel»", async () => {
    const email = await renderAccessInvitation("es", {
      businessName: "Soda La Ceiba",
      role: "cashier",
      signInUrl,
    });
    expect(email.subject).toBe("Ya puedes entrar al panel de Soda La Ceiba");
    expect(email.html).toContain("Ya puedes entrar al panel de Soda La Ceiba</h1>");
    expect(email.html).toContain("Te agregaron con el rol de <strong>Caja</strong>.");
    expect(email.text).toContain(
      "Te agregaron con el rol de Caja. Desde el panel puedes registrar las compras de los huéspedes.",
    );
    expect(email.html).toContain(`href="${signInUrl}"`);
    expect(email.text).toContain("Entrar al panel");
    expect(email.text).toContain(
      "Entra con este mismo correo, con Google o con un código que te enviamos. No necesitas contraseña.",
    );
    expect(email.text).toContain("Si no esperabas este correo, puedes ignorarlo.");
  });

  it("tells an owner they see the whole panel, and speaks English", async () => {
    const owner = await renderAccessInvitation("es", {
      businessName: "Soda La Ceiba",
      role: "owner",
      signInUrl,
    });
    expect(owner.text).toContain(
      "Te agregaron con el rol de Dueño. Puedes ver todo el panel del comercio.",
    );
    const english = await renderAccessInvitation("en", {
      businessName: "Soda La Ceiba",
      role: "cashier",
      signInUrl: "https://portal.example.test/en/provider/sign-in",
    });
    expect(english.subject).toBe("You can now sign in to the Soda La Ceiba panel");
    expect(english.text).toContain("You were added with the Cashier role.");
    expect(english.text).toContain("Open the panel");
  });

  it("carries no token and escapes the business name", async () => {
    const email = await renderAccessInvitation("es", {
      businessName: "<b>Soda</b>",
      role: "cashier",
      signInUrl,
    });
    expect(email.html).not.toContain("<b>Soda</b>");
    expect(email.html.match(/href="[^"]*"/g)).toEqual([`href="${signInUrl}"`]);
  });
});
