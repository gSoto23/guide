/**
 * Leaves for a signed-out page with a full page load (spec 042 FR-008). The client router's cache
 * can hold pages the server drew with this account's data; it goes with the old page, so Back
 * never shows them to whoever signs in next.
 */
export function leaveSignedOut(path: string): void {
  window.location.replace(path);
}
