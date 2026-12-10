"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";

/** «Panel de comercio» in «Mi cuenta», for a host who is also a business access (spec 029). */
export function ProviderLinkCard({ locale }: { locale: string }) {
  const t = useTranslations("provider.link");
  const me = useMeContext()?.me;
  if (!me?.hasProviderAccess) return null;
  return (
    <section className="card" aria-labelledby="provider-link-title">
      <h2 id="provider-link-title">{t("title")}</h2>
      <p className="muted">{t("body")}</p>
      <Link className="button button-secondary" href={`/${locale}/provider`}>
        {t("open")}
      </Link>
    </section>
  );
}
