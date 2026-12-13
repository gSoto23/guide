import type { ReactNode } from "react";
import { PropertyTabs } from "@/components/properties/property-tabs";

/** Every page of a house shows its tabs (spec 032a FR-014). */
export default async function PropertyLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string; propertyId: string }>;
}) {
  const { locale, propertyId } = await params;
  return (
    <>
      <PropertyTabs locale={locale} propertyId={propertyId} />
      {children}
    </>
  );
}
