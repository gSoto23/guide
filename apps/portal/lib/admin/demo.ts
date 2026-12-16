/**
 * Spec 035 FR-012: an admin list's address with the demo rows when staff tick «Incluir demo»; the
 * list and its figures then count them. Exports never do (spec 031b FR-021).
 */
export function withDemo(path: string, include: boolean): string {
  if (!include) return path;
  return `${path}${path.includes("?") ? "&" : "?"}includeDemo=true`;
}
