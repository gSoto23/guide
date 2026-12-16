/**
 * «Ajustes» as a list of sections (spec 036a FR-016 to FR-019): each section is its own page. Plan
 * and Equipo are for the people who manage the workspace, as their cards were (spec 032c).
 */
export type SettingsSection = "assistant" | "plan" | "members" | "account" | "security";

const SECTIONS: { key: SettingsSection; managers: boolean }[] = [
  { key: "assistant", managers: false },
  { key: "plan", managers: true },
  { key: "members", managers: true },
  { key: "account", managers: false },
  { key: "security", managers: false },
];

/** The sections a member sees, in order; with no workspace only Cuenta and Seguridad. */
export function settingsSections(workspace: { canManage: boolean } | null): SettingsSection[] {
  return SECTIONS.filter(
    (section) =>
      (workspace !== null || section.key === "account" || section.key === "security") &&
      (!section.managers || workspace?.canManage === true),
  ).map((section) => section.key);
}

export function sectionPath(locale: string, section: SettingsSection): string {
  return `/${locale}/settings/${section}`;
}

const OLD_ANCHORS: Record<string, SettingsSection> = {
  "#asistente": "assistant",
  "#plan": "plan",
  "#equipo": "members",
};

/** The page an old «Ajustes» anchor stood for (/settings#equipo → Equipo), or null. */
export function sectionForAnchor(hash: string): SettingsSection | null {
  return OLD_ANCHORS[hash] ?? null;
}
