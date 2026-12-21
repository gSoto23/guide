import type { StayDays } from "@guidesk/domain/time-text";
import { createContext, useContext } from "react";

/**
 * The guest's state the host's preview renders (spec 032c R2): the stay link inside its window,
 * the property link, or a stay that ended. On the guide nothing provides it, the markup keeps its
 * placeholders, and the page script fills them for the session it reads.
 */
export type GuestViewState =
  { state: "inside"; stay: StayDays } | { state: "public" } | { state: "ended" };

export const GuestViewContext = createContext<GuestViewState | null>(null);

/** The preview's state, or null on the guide. */
export function useGuestView(): GuestViewState | null {
  return useContext(GuestViewContext);
}
