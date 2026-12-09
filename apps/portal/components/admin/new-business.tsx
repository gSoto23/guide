"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BusinessForm } from "./business-form";

/** «Nuevo comercio» (spec 027 US2): the form, then the new business's page. */
export function NewBusiness({
  locale,
  mapsKey,
  nonce,
}: {
  locale: string;
  mapsKey: string | null;
  nonce?: string;
}) {
  const t = useTranslations("admin.businesses");
  const router = useRouter();
  return (
    <section className="business-detail" aria-labelledby="new-business-title">
      <h2 id="new-business-title">{t("newTitle")}</h2>
      <BusinessForm
        locale={locale}
        mapsKey={mapsKey}
        nonce={nonce}
        onSaved={(saved) => {
          // A full load: the business page holds the pin picker (spec 026 research R10).
          window.location.assign(`/${locale}/admin/businesses/${saved.id}`);
        }}
        onCancel={() => router.push(`/${locale}/admin/businesses`)}
      />
    </section>
  );
}
