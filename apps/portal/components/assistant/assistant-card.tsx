"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { WorkspaceAssistant } from "@guidesk/contracts";
import { ASSISTANT_TEST_ANCHOR } from "@/lib/assistant";
import { useWorkspace } from "@/lib/use-workspace";

/**
 * A summary of the workspace's assistant settings with a link to the settings screen (feature 007,
 * spec 025 FR-009). On a property page the link opens "test the assistant" on that property.
 */
export function AssistantCard({ locale, propertyId }: { locale: string; propertyId?: string }) {
  const t = useTranslations("assistant");
  const workspace = useWorkspace();
  const id = useId();
  const [summary, setSummary] = useState<WorkspaceAssistant | null>(null);

  useEffect(() => {
    if (!workspace) return;
    let active = true;
    workspace.api
      .get<WorkspaceAssistant>("/assistant")
      .then((value) => active && setSummary(value))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [workspace]);

  if (!workspace || !summary) return null;
  const href = propertyId
    ? `/${locale}/settings/assistant?property=${encodeURIComponent(propertyId)}#${ASSISTANT_TEST_ANCHOR}`
    : `/${locale}/settings/assistant`;
  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("title")}</h2>
      <ul className="why-list">
        <li>{t("summary.tone", { tone: t(`tone.${summary.tone}`) })}</li>
        <li>
          {summary.contacts.mode === "all"
            ? t("summary.contactsAll")
            : t("summary.contactsSelected", { count: summary.contacts.memberIds.length })}
        </li>
      </ul>
      <p>
        <Link href={href}>{propertyId ? t("summary.test") : t("summary.configure")}</Link>
      </p>
    </section>
  );
}
