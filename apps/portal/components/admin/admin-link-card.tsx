"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";

/** «Admin Guidesk» in «Mi cuenta», for staff only (spec 027 FR-008). */
export function AdminLinkCard({ locale }: { locale: string }) {
  const t = useTranslations("admin.frame");
  const me = useMeContext()?.me;
  if (!me?.isStaff) return null;
  return (
    <section className="card" aria-labelledby="admin-link-title">
      <h2 id="admin-link-title">{t("linkTitle")}</h2>
      <p className="muted">{t("linkBody")}</p>
      <Link className="button button-secondary" href={`/${locale}/admin`}>
        {t("open")}
      </Link>
    </section>
  );
}
