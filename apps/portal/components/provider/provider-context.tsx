"use client";

import { createContext, useContext } from "react";
import type { ProviderAccess, ProviderBusiness } from "@guidesk/contracts";

export interface ProviderContextValue {
  locale: string;
  accesses: readonly ProviderAccess[];
  access: ProviderAccess;
  business: ProviderBusiness;
  /** Guidesk's contact address (FR-037), or null. */
  contactEmail: string | null;
  /** Opens another of the person's businesses, at `path` after the locale (the panel's home). */
  switchBusiness: (businessId: string, path?: string) => void;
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
