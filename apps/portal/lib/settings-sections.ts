/**
 * «Ajustes» as a list of sections, each its own page (spec 036a FR-016 to FR-019), in two groups
 * since 2026-12-16 (founder): the workspace's and the person's own. Plan and Equipo are for the
 * people who manage the workspace.
 */
export type SettingsSection =
  "assistant" | "contacts" | "plan" | "members" | "workspace" | "account" | "security";

type SettingsGroup = "workspace" | "you";

const SECTIONS: readonly { key: SettingsSection; group: SettingsGroup; managers?: true }[] = [
  { key: "assistant", group: "workspace" },
  { key: "contacts", group: "workspace" },
  { key: "plan", group: "workspace", managers: true },
  { key: "members", group: "workspace", managers: true },
  { key: "workspace", group: "workspace" },
  { key: "account", group: "you" },
  { key: "security", group: "you" },
];

/** The groups a member sees, in order; with no workspace only their own. */
export function settingsGroups(
  workspace: { canManage: boolean } | null,
): { group: SettingsGroup; sections: SettingsSection[] }[] {
  return (["workspace", "you"] as const)
    .map((group) => ({
      group,
      sections: SECTIONS.filter(
        (section) =>
          section.group === group &&
          (group === "you" || workspace !== null) &&
          (!section.managers || workspace?.canManage === true),
      ).map((section) => section.key),
    }))
    .filter(({ sections }) => sections.length > 0);
}

/** Whether a member can open a section, and the first one, which /settings shows on a desktop. */
export function settingsSections(workspace: { canManage: boolean } | null): SettingsSection[] {
  return settingsGroups(workspace).flatMap(({ sections }) => sections);
}

export function sectionPath(locale: string, section: SettingsSection): string {
  return `/${locale}/settings/${section}`;
}

const OLD_ANCHORS: Record<string, SettingsSection> = {
  "#asistente": "assistant",
  "#plan": "plan",
  "#equipo": "members",
  // «Espacio de trabajo» was a card in «Cuenta» (spec 032c FR-015): /settings/account#espacio.
  "#espacio": "workspace",
};

/** The page an old «Ajustes» anchor stood for (/settings#equipo → Equipo), or null. */
export function sectionForAnchor(hash: string): SettingsSection | null {
  return OLD_ANCHORS[hash] ?? null;
}
