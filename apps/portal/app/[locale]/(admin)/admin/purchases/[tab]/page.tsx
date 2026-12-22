import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { PurchasesAudit } from "@/components/admin/audit/purchases-audit";
import { isAuditTab } from "@/lib/admin/audit";

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

/** «Compras» (spec 033, screen A4; spec 039): `/invoices`, `/warnings`, `/missing`, `/all`. */
export default async function PurchasesTabRoute({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; tab: string }>;
  searchParams: Promise<Query>;
}) {
  const { locale, tab } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  if (!isAuditTab(tab)) notFound();
  return (
    <PurchasesAudit
      locale={locale}
      tab={tab}
      query={{
        id: one(query.id),
        month: one(query.month),
        businessId: one(query.businessId),
        codeId: one(query.codeId),
        kind: one(query.kind),
        photo: one(query.photo) === "none" ? "none" : undefined,
      }}
    />
  );
}
