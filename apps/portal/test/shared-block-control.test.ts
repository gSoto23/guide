import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { GuideSharedBlock, GuideView, SectionView } from "@guidesk/contracts";

vi.mock("@/lib/use-workspace", () => ({
  useWorkspace: () => ({ workspaceId: "w1", role: "owner", canManage: true, api: {} }),
}));

const { SharedBlockControl, sharedBlockOf } =
  await import("../components/guide/builder/shared-block-control");

/** Spec 032b US3 (T019): the share switch, the shared line and who may share. */
function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  );
}

const section = (kind: SectionView["kind"]) =>
  ({ id: `s-${kind}`, kind, title: null, revision: 2, items: [] }) as unknown as SectionView;

const block = (extra: Partial<GuideSharedBlock>): GuideSharedBlock => ({
  id: "b1",
  name: "Normas de la casa",
  sectionKind: "house_rules",
  mode: "inherit",
  houses: 3,
  allProperties: false,
  published: true,
  hasUnpublishedChanges: false,
  revision: 4,
  ...extra,
});

const view = (sharedBlocks: GuideSharedBlock[], canEdit = true) =>
  ({ canEdit, sharedBlocks }) as unknown as GuideView;

const control = (target: SectionView, guide: GuideView) =>
  render(
    createElement(SharedBlockControl, {
      propertyId: "p1",
      view: guide,
      section: target,
      onWrite: () => undefined,
      onReload: async () => undefined,
    }),
  );

describe("the share control (spec 032b US3)", () => {
  it("offers to share a standard block", () => {
    const html = control(section("house_rules"), view([]));
    expect(html).toContain("Compartir con otras propiedades");
    expect(html).toContain('role="switch"');
  });

  it("says how many houses show a shared block, with the houses and a copy", () => {
    const html = control(section("house_rules"), view([block({})]));
    expect(html).toContain("Compartido con 3 casas: los cambios se ven en todas.");
    expect(html).toContain("Elegir casas");
    expect(html).toContain("Hacer una copia solo para esta casa");
    expect(html).not.toContain('role="switch"');
  });

  it("names this house's own copy", () => {
    const html = control(section("house_rules"), view([block({ mode: "override" })]));
    expect(html).toContain("Esta casa usa su propia copia de «Normas de la casa».");
  });

  it("is not offered for the fixed block, custom blocks, or someone who only reads", () => {
    expect(control(section("arrival"), view([]))).toBe("");
    expect(control(section("custom"), view([]))).toBe("");
    expect(control(section("house_rules"), view([], false))).toBe("");
  });

  it("finds the shared block a block shows", () => {
    expect(sharedBlockOf(view([block({})]), section("house_rules"))?.id).toBe("b1");
    expect(sharedBlockOf(view([block({ mode: "exclude" })]), section("house_rules"))).toBeNull();
    expect(sharedBlockOf(view([block({})]), section("wifi"))).toBeNull();
  });
});
