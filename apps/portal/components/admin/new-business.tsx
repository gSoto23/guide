"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BusinessForm } from "./business-form";
import { useBusinesses } from "./businesses-shell";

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
  const list = useBusinesses();
  return (
    <section className="business-detail" aria-labelledby="new-business-title">
      <h2 id="new-business-title">{t("newTitle")}</h2>
      <BusinessForm
        locale={locale}
        mapsKey={mapsKey}
        nonce={nonce}
        onSaved={(saved) => {
          list?.reload();
          router.push(`/${locale}/admin/businesses/${saved.id}`);
        }}
        onCancel={() => router.push(`/${locale}/admin/businesses`)}
      />
    </section>
  );
}
