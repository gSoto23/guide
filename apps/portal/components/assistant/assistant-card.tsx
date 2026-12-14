"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { WorkspaceAssistant } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";

/**
 * A summary of the workspace's assistant settings with a link to the settings screen (feature 007,
 * spec 025 FR-009).
 */
export function AssistantCard({ locale }: { locale: string }) {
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
        <Link href={`/${locale}/settings/assistant`}>{t("summary.configure")}</Link>
      </p>
    </section>
  );
}
