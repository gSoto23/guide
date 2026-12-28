import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { formButtonClass, publishFilled } from "../lib/guide/publish";
import { StepForm } from "../components/guide/step-form";

/**
 * Spec 044 FR-D05 (follow-up 6 after #155): the guide editor keeps one filled button (spec 035
 * FR-001). «Publicar» is filled while there is something to publish (FR-005); the forms inside the
 * open block are filled only when it is not.
 */
const view = (status: "draft" | "published", hasUnpublishedChanges: boolean, canEdit = true) => ({
  canEdit,
  status,
  hasUnpublishedChanges,
});

describe("the guide editor's one filled button", () => {
  it("fills «Publicar» only while there is something to publish, and only for an editor", () => {
    expect(publishFilled(view("draft", false))).toBe(true);
    expect(publishFilled(view("published", true))).toBe(true);
    expect(publishFilled(view("published", false))).toBe(false);
    expect(publishFilled(view("draft", true, false))).toBe(false);
  });

  it("gives the forms the other style", () => {
    expect(formButtonClass(view("draft", false))).toBe("button button-secondary");
    expect(formButtonClass(view("published", true))).toBe("button button-secondary");
    expect(formButtonClass(view("published", false))).toBe("button button-primary");
  });

  it("draws the step form's save in the style it is given", () => {
    const html = (saveClass?: string) =>
      renderToStaticMarkup(
        createElement(NextIntlClientProvider, {
          locale: "es",
          messages: es,
          children: createElement(StepForm, {
            onSave: async () => {},
            onCancel: () => {},
            ...(saveClass ? { saveClass } : {}),
          }),
        }),
      );
    expect(html()).toContain('<button type="submit" class="button button-primary">Guardar paso');
    expect(html("button button-secondary")).toContain(
      '<button type="submit" class="button button-secondary">Guardar paso',
    );
  });
});
