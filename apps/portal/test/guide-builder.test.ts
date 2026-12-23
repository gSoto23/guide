import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { GuideView, SectionView } from "@guidesk/contracts";
import { ConfirmProvider } from "../components/confirm-dialog";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
// The upload buttons and forms load on demand in the app; here they are left out.
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/lib/use-workspace", () => ({
  useWorkspace: () => ({ workspaceId: "w1", role: "owner", canManage: true, api: {} }),
}));

const { BlockList } = await import("../components/guide/builder/block-list");
const { BlockEditor } = await import("../components/guide/builder/block-editor");
const { MoreMenu } = await import("../components/guide/builder/more-menu");

const section = (id: string, kind: SectionView["kind"], extra: Partial<SectionView> = {}) =>
  ({
    id,
    kind,
    title: null,
    position: 0,
    hidden: false,
    revision: 1,
    status: "ready",
    completeness: 100,
    cover: null,
    items: [],
    ...extra,
  }) as SectionView;

const VIEW = {
  id: "g1",
  propertyId: "p1",
  propertyName: "Casa Colibrí",
  status: "published",
  hasUnpublishedChanges: true,
  publishedVersion: 3,
  draftState: "ready",
  completeness: 92,
  languages: ["es"],
  mainLanguage: "es",
  setupReady: true,
  facts: { checkInTime: "15:00", checkoutTime: "11:00", maxGuests: 4, address: null },
  sections: [
    section("s-wifi", "wifi", {
      cover: {
        id: "m1",
        kind: "image",
        status: "ready",
        rejectReason: null,
        width: 800,
        height: 600,
        durationMs: null,
        videoCodec: null,
        bytes: 1,
        urls: { small: "https://media.test/s.webp", large: "https://media.test/l.webp" },
      },
    }),
    section("s-arrival", "arrival", { status: "needs_review" }),
    section("s-parking", "parking", { hidden: true }),
    section("s-rules", "house_rules"),
  ],
  lockedFields: [],
  missingTopics: [{ topicId: "house_rules.smoking", sectionKind: "house_rules", weight: 1 }],
  topicMarks: {},
  sharedBlocks: [
    {
      id: "b1",
      name: "Normas",
      sectionKind: "house_rules",
      mode: "inherit",
      houses: 4,
      allProperties: true,
      published: true,
      hasUnpublishedChanges: false,
    },
  ],
  aiHelp: { used: 3, cap: 30, renewsAt: "2027-01-01T00:00:00.000Z" },
  canEdit: true,
} as unknown as GuideView;

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(ConfirmProvider, null, element),
    }),
  );
}

const list = (view: GuideView, openId: string | null = "s-arrival") =>
  render(
    createElement(BlockList, {
      locale: "es",
      propertyId: "p1",
      view,
      openId,
      onChoose: () => false,
      onView: () => undefined,
    }),
  );

const editor = (view: GuideView, id: string) =>
  render(
    createElement(BlockEditor, {
      locale: "es",
      propertyId: "p1",
      view,
      section: view.sections.find((candidate) => candidate.id === id)!,
      onWrite: () => undefined,
      onView: () => undefined,
      onReload: async () => undefined,
    }),
  );

describe("the guide builder's block list (spec 032b US1, T009)", () => {
  it("puts «Bienvenida y check-in» first, fixed and without a handle", () => {
    const html = list(VIEW);
    const rows = html.split('<li class="block-row"').slice(1);
    expect(rows[0]).toContain("Bienvenida y check-in");
    expect(rows[0]).toContain("fija");
    expect(rows[0]).not.toContain("drag-handle");
    expect(rows.slice(1).every((row) => row.includes('class="drag-handle"'))).toBe(true);
    expect(html).toContain("Bloques");
    expect(html).toContain("arrastra para ordenar");
    expect(html).toContain("+ Agregar bloque");
  });

  it("shows each block's thumbnail and what it lacks, hidden, to review and shared", () => {
    const html = list(VIEW);
    expect(html).toContain('src="https://media.test/s.webp"');
    expect(html).toContain("falta 1 dato");
    expect(html).toContain("Compartido · 4 casas");
    expect(html).toContain("oculto");
    expect(html).toContain("fija · por revisar");
    expect(html).toMatch(
      /href="\/es\/properties\/p1\/guide\/sections\/s-arrival" class="block-link" aria-current="true"/,
    );
  });

  it("loads each thumbnail in its smallest size, lazily and at low priority (spec 042 FR-014)", () => {
    const img = list(VIEW).match(/<img [^>]*>/g) ?? [];
    expect(img).toHaveLength(1);
    expect(img[0]).toContain('src="https://media.test/s.webp"');
    expect(img[0]).toContain('alt=""');
    expect(img[0]).toContain('loading="lazy"');
    expect(img[0]).toMatch(/fetchpriority="low"/i);
  });

  it("is read-only for an invitado: no handles and no new block", () => {
    const html = list({ ...VIEW, canEdit: false });
    expect(html).not.toContain("drag-handle");
    expect(html).not.toContain("Agregar bloque");
    expect(html).not.toContain("arrastra para ordenar");
  });
});

describe("the block editor (spec 032b US1, T009)", () => {
  it("links «Bienvenida y check-in» to the house details and offers no hide or delete", () => {
    const html = editor(VIEW, "s-arrival");
    expect(html).toContain('href="/es/properties/p1/details"');
    expect(html).toContain("Editar datos de la casa");
    expect(html).not.toContain("Ocultar bloque");
    expect(html).not.toContain("Eliminar bloque");
    expect(html).toContain("Agregar al bloque");
    for (const label of ["Texto", "Pasos"]) expect(html).toContain(`>${label}</button>`);
  });

  it("shows the block's photo, the missing topics and the hide action", () => {
    const wifi = editor(VIEW, "s-wifi");
    expect(wifi).toContain('src="https://media.test/l.webp"');
    expect(wifi).toContain("Quitar foto");
    const rules = editor(VIEW, "s-rules");
    expect(rules).toContain("Lo que los huéspedes preguntan y aún falta aquí");
    expect(rules).toContain(es.guide.topics.house_rules.smoking.name);
    expect(rules).toContain("No aplica");
    expect(rules).toContain("Ocultar bloque");
    // V1 FD 19: adding content comes before what is missing.
    expect(rules.indexOf("Agregar al bloque")).toBeLessThan(
      rules.indexOf("Lo que los huéspedes preguntan y aún falta aquí"),
    );
  });

  it("has no editing for an invitado", () => {
    const html = editor({ ...VIEW, canEdit: false }, "s-rules");
    expect(html).not.toContain("Agregar al bloque");
    expect(html).not.toContain("Ocultar bloque");
    expect(html).not.toContain("No aplica");
    expect(html).not.toContain("Quitar foto");
  });

  it("fits photos, step photos and videos to the card with a rule, never a style attribute", () => {
    // The editor arrives drawn by the server (spec 042), and the CSP refuses style attributes in
    // that HTML: the browser would draw a 1600 px photo at 1600 px and the page would scroll.
    const media = (id: string, kind: "image" | "video") => ({
      id,
      kind,
      status: "ready",
      rejectReason: null,
      width: 1600,
      height: 1200,
      durationMs: kind === "video" ? 6000 : null,
      videoCodec: kind === "video" ? "h264" : null,
      bytes: 1,
      urls:
        kind === "video"
          ? { original: "https://media.test/v.mp4" }
          : { small: "https://media.test/s.webp" },
    });
    const text = (...lines: string[]) => ({
      es: {
        doc: {
          type: "doc",
          content: lines.map((line) => ({
            type: "paragraph",
            content: [{ type: "text", text: line }],
          })),
        },
        origin: "host",
        state: "current",
        pendingReason: null,
      },
    });
    const item = (id: string, kind: string, extra: object) => ({
      id,
      kind,
      position: 0,
      source: "manual",
      sourceDetail: null,
      reviewed: true,
      sourceLanguage: "es",
      topics: [],
      factKey: null,
      media: null,
      recommendation: null,
      texts: {},
      sharedBlockId: null,
      ...extra,
    });
    const view = {
      ...VIEW,
      sections: VIEW.sections.map((block) =>
        block.id === "s-arrival"
          ? {
              ...block,
              items: [
                item("i-photo", "image", {
                  media: media("m-photo", "image"),
                  texts: text("Entrada"),
                }),
                item("i-video", "video", { media: media("m-video", "video") }),
                item("i-step", "step", {
                  media: media("m-step", "image"),
                  texts: text("La puerta azul", "Al fondo del jardín"),
                }),
              ],
            }
          : block,
      ),
    } as unknown as GuideView;
    for (const canEdit of [true, false]) {
      const html = editor({ ...view, canEdit }, "s-arrival");
      expect(html.match(/class="content-item-media"/g), `canEdit ${canEdit}`).toHaveLength(3);
      expect(html, `canEdit ${canEdit}`).not.toMatch(/\sstyle="/);
      expect(list({ ...view, canEdit })).not.toMatch(/\sstyle="/);
    }
  });
});

describe("«Más» (spec 032b US5)", () => {
  const more = (view: GuideView) =>
    render(
      createElement(MoreMenu, {
        locale: "es",
        propertyId: "p1",
        view,
        onUnpublished: async () => undefined,
      }),
    );

  it("lists versions and protected details, and unpublish for editors of a published guide", () => {
    const html = more(VIEW);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('href="/es/properties/p1/guide/versions"');
    expect(html).toContain("Datos protegidos (0)");
    expect(html).toContain("Despublicar");
    expect(html).not.toContain("/translations");
    expect(more({ ...VIEW, canEdit: false })).not.toContain("Despublicar");
  });
});
