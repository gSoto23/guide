import { headers } from "next/headers";
import { setRequestLocale } from "next-intl/server";
import { PropertyListView } from "@/components/properties/property-list";
import { RemovedProperties } from "@/components/properties/removed-properties";
import { ServerDrawn } from "@/lib/me-context";
import { firstScreenPhotos } from "@/lib/property-grid";
import { serverProperties } from "@/lib/server-read";

/** Properties of the current workspace (FR-006, T045), or the removed ones (FR-045, T119). */
export default async function PropertiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { locale } = await params;
  const { view } = await searchParams;
  setRequestLocale(locale);
  // Spec 042 FR-006: the list drawn with the host's houses; the browser loads it if this gives up.
  const read = view === "removed" ? null : await serverProperties();
  const request = await headers();
  // FR-013: the photos on the first screen load at once; how many depends on the device.
  const onFirstScreen = firstScreenPhotos(
    request.get("sec-ch-ua-mobile"),
    request.get("user-agent"),
  );
  return (
    <main className="page-wide">
      {view === "removed" ? (
        <RemovedProperties locale={locale} />
      ) : (
        <ServerDrawn>
          <PropertyListView locale={locale} read={read} onFirstScreen={onFirstScreen} />
        </ServerDrawn>
      )}
    </main>
  );
}
