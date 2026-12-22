"use client";

import { createContext, useContext } from "react";
import type { ProviderAccess, ProviderBusiness } from "@guidesk/contracts";

export interface ProviderContextValue {
  locale: string;
  accesses: readonly ProviderAccess[];
  access: ProviderAccess;
  business: ProviderBusiness;
  /** The signed-in person, for the frame (spec 039). */
  person: { name: string; email: string };
  /** Guidesk's contact address (FR-037), or null. */
  contactEmail: string | null;
  /**
   * Opens another of the person's businesses, at `path` after the locale (the panel's home);
   * `replace` drops the current page from the history (the booking link's token).
   */
  switchBusiness: (businessId: string, target?: { path?: string; replace?: boolean }) => void;
  /** Reads the accesses and the business again (after a lock ends, for example). */
  refresh: () => Promise<void>;
}

export const ProviderContext = createContext<ProviderContextValue | null>(null);

/** The chosen business and the person's accesses, inside the provider panel. */
export function useProvider(): ProviderContextValue {
  const value = useContext(ProviderContext);
  if (!value) throw new Error("useProvider is only available inside the provider panel");
  return value;
}
