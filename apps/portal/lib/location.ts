/**
 * A stored approximate location for display. Sign-ins before 2026-12-14 kept CloudFront's
 * URL-encoded city («San Jos%C3%A9»); a malformed escape shows as stored.
 */
export function displayLocation(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
