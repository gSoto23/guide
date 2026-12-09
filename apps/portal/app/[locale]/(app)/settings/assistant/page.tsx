import { setRequestLocale } from "next-intl/server";
import { AssistantSettingsForm } from "@/components/assistant/assistant-settings-form";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The workspace's assistant settings and "test the assistant" (feature 007, spec 025 FR-009;
 * screen H-26). `?property=` preselects the property to test, from a property's page.
 */
export default async function AssistantSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ property?: string }>;
}) {
  const { locale } = await params;
  const { property } = await searchParams;
  setRequestLocale(locale);
  return (
    <main>
      <AssistantSettingsForm
        locale={locale}
        testPropertyId={property && UUID.test(property) ? property : undefined}
      />
    </main>
  );
}
