"use client";

import Link from "next/link";
import { useId } from "react";
import { useTranslations } from "next-intl";
import { useMeContext } from "@/lib/me-context";
import { sectionPath, settingsGroups, type SettingsSection } from "@/lib/settings-sections";
import { useWorkspace } from "@/lib/use-workspace";

/**
 * The sections of «Ajustes» in two groups, the workspace's under its name and the person's own
 * (founder 2026-12-16): rows with a description on a phone, and a compact list beside the section
 * on a desktop, the current one marked.
 */
export function SettingsList({
  locale,
  current,
  compact = false,
}: {
  locale: string;
  current?: SettingsSection;
  compact?: boolean;
}) {
  const t = useTranslations("settings");
  const id = useId();
  const me = useMeContext()?.me;
  const workspace = useWorkspace();
  if (!me) return null;
  const name = me.memberships.find(
    (membership) => membership.workspaceId === workspace?.workspaceId,
  )?.workspaceName;
  // Beside a section the page's title comes later in the document, so these are not headings.
  const Title = compact ? "p" : "h2";
  return (
    <>
      {settingsGroups(workspace).map(({ group, sections }) => (
        <div key={group} className={compact ? "settings-nav" : "setting-group"}>
          <Title id={`${id}-${group}`} className="settings-group-title">
            {group === "workspace" ? name : t("you")}
          </Title>
          <ul className={compact ? undefined : "setting-rows"} aria-labelledby={`${id}-${group}`}>
            {sections.map((key) => (
              <li key={key} className={compact ? undefined : "setting-row setting-row-more"}>
                <Link
                  className={compact ? "settings-nav-link" : "setting-more"}
                  href={sectionPath(locale, key)}
                  aria-current={key === current ? "page" : undefined}
                >
                  {compact ? (
                    t(`rows.${key}.title`)
                  ) : (
                    <>
                      <span className="setting-text">
                        <strong>{t(`rows.${key}.title`)}</strong>
                        <span className="muted">
                          {key === "workspace" && workspace?.role !== "owner"
                            ? t("rows.workspace.bodyMember")
                            : t(`rows.${key}.body`)}
                        </span>
                      </span>
                      <span className="setting-chevron" aria-hidden="true">
                        ›
                      </span>
                    </>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
