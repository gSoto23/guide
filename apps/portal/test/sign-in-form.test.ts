import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { LegalDocument } from "../components/public/legal-document";
import { PublicShell } from "../components/public/public-shell";
import { SignInForm } from "../components/sign-in-form";
import { publicCatalog } from "../lib/public/catalog";
import { publicSettings } from "../lib/public/settings";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

function signIn(variant: "host" | "provider"): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(SignInForm, { locale: "es", variant }),
    }),
  );
}

function shell(header: "full" | "plain"): string {
  return renderToStaticMarkup(
    createElement(PublicShell, {
      locale: "es",
      page: "/privacy",
      catalog: publicCatalog("es"),
      settings: publicSettings({}),
      header,
      children: createElement("p", null, "Texto"),
    }),
  );
}

describe("the sign-in form (spec 036b FR-022, FR-023)", () => {
  it("shows no error before an address is typed; the button waits only for the page's script", () => {
    const html = signIn("host");
    // The server's page: a tap before the script would reload it and lose the address. Once the
    // script runs the button is enabled with any address (a11y e2e, the inline error).
    expect(html).toMatch(/<button type="submit" class="button button-primary" disabled="">/);
    expect(html).not.toContain("aria-invalid");
    expect(html).not.toContain("field-error");
    expect(html).toContain("correo");
    // Decision 6: the visible Spanish text says «correo», never «email».
    const text = html.split(/[<>]/).filter((_, index) => index % 2 === 0);
    expect(text.join(" ")).not.toMatch(/\bemail\b/i);
  });

  it("gives a business the network's «no access» line", () => {
    const html = signIn("provider");
    expect(html).toContain(
      "¿Tu comercio aún no está en la red? Escríbele a tu contacto de Guidesk.",
    );
  });

  it("has the inline error and the sign-in title in the catalog", () => {
    expect(es.auth.emailInvalid).toBe("Escribe un correo completo, como nombre@ejemplo.com");
    expect(es.auth.documentTitle).toBe("Entrar · Guidesk");
    expect(es.auth.providerTagline).toBe("Huéspedes de las casas cercanas, directo a tu comercio.");
  });
});

describe("the public shell (spec 036b FR-024)", () => {
  it("links to the business sign-in from the footer", () => {
    expect(shell("full")).toContain('<a href="/es/provider/sign-in">Para comercios</a>');
  });

  it("shows a guest from the guide a header without host sign-up links, and keeps from=guide", () => {
    const html = shell("plain");
    expect(html).not.toContain('href="/es/sign-in"');
    expect(html).not.toContain("public-sections");
    expect(html).toContain('href="/es/terms?from=guide"');
    expect(html).toContain('href="/en/privacy?from=guide"');
  });
});

describe("a legal page (spec 036b FR-026)", () => {
  it("puts the contents between the heading and the text, for the side column", () => {
    const catalog = publicCatalog("es");
    const html = renderToStaticMarkup(
      createElement(LegalDocument, {
        locale: "es",
        title: catalog.privacy.title,
        intro: catalog.privacy.intro,
        sections: catalog.privacy.sections,
        updatedLabel: catalog.legal.updated,
        tocLabel: catalog.legal.toc,
        values: { company: "Guidesk" },
      }),
    );
    expect(html).toMatch(
      /<div class="legal-head"><h1>.*<\/div><nav class="legal-toc".*<\/nav><div class="legal-text"><section/,
    );
  });
});
