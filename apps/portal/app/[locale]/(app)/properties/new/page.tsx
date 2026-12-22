import { getTranslations, setRequestLocale } from "next-intl/server";
import { START_OPTION_ICONS } from "@/components/properties/start-option-icons";
import { StartOptionsPanel } from "@/components/properties/start-options";
import { ServerDrawn } from "@/lib/me-context";
import { serverStartOptions } from "@/lib/server-read";

/**
 * "Add property": the starting options, the recommended one first (FR-008, T045). Coming from
 * onboarding (`?path=`), it is spec 001's first-property step, with the subtitle of the host's
 * path (spec 001 V1 to V3).
 */
export default async function NewPropertyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ path?: string }>;
}) {
  const { locale } = await params;
  const { path } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("properties");
  const first = path === "manager" || path === "individual";
  // Spec 042 FR-006: drawn with the options; the browser loads them if this read gives up.
  const read = await serverStartOptions();
  return (
    <main>
      <ServerDrawn>
        <StartOptionsPanel
          locale={locale}
          icons={START_OPTION_ICONS}
          read={read}
          {...(first
            ? {
                title: t("firstTitle"),
                subtitle: t(path === "manager" ? "managerSubtitle" : "individualSubtitle"),
              }
            : {})}
        />
      </ServerDrawn>
    </main>
  );
}
