/**
 * Spec 031b FR-021: a «Cobros» or «Pagos» list's address with the demo rows when staff tick
 * «Incluir demo». The tiles and exports never count them.
 */
export function withDemo(path: string, include: boolean): string {
  if (!include) return path;
  return `${path}${path.includes("?") ? "&" : "?"}includeDemo=true`;
}
