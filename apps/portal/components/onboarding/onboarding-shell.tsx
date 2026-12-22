import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Illustration, welcomeScene } from "@guidesk/ui";
import { BrandLogo } from "../brand-logo";
import { SignOutButton } from "../shell/sign-out-button";

const STEPS = [1, 2, 3] as const;

/**
 * Onboarding's own frame (spec 041 FR-001, drawings 1 and 2): the sign-in page's split layout,
 * with no portal menu or workspace switcher. The logo and «Cerrar sesión» sit on top of the form;
 * from 1024 px «Lo que sigue» fills the white panel beside it, and phones leave it out. It
 * renders on the server, so it stays in place while the form loads.
 */
export async function OnboardingShell({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "onboarding.next" });
  return (
    <div className="auth-shell onboarding-shell">
      <div className="auth-panel">
        <header className="onboarding-header">
          {/* Not a link: the way on is «Continuar» or «Omitir por ahora». */}
          <BrandLogo alt="Guidesk" height={30} />
          <SignOutButton locale={locale} className="button button-link onboarding-sign-out" />
        </header>
        {children}
      </div>
      <aside className="auth-brand-panel" aria-labelledby="next-steps-title">
        <Illustration data={welcomeScene} width={280} />
        <div className="next-steps">
          <h2 id="next-steps-title">{t("title")}</h2>
          <ol>
            {STEPS.map((step) => (
              <li key={step}>
                <span className="next-step-number" aria-hidden="true">
                  {step}
                </span>
                <span>
                  <strong>{t(`step${step}Title`)}</strong>
                  <span className="muted">{t(`step${step}Body`)}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}
