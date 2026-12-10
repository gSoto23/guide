"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { ProviderBookingLink } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { bookingLinkPath } from "@/lib/provider/api";
import { bookingRefusal } from "./booking-text";
import { useProvider } from "./provider-context";

/**
 * The WhatsApp message's booking link (spec 030 FR-011, research D2), after sign-in: the API
 * resolves the token for this person, and the page opens the booking in its business, replacing
 * the link in the history so the token leaves the address bar. Another business's booking and a
 * bad token read the same «not found».
 */
export function BookingLinkPage({ token }: { token: string }) {
  const t = useTranslations("provider.bookings");
  const router = useRouter();
  const { locale, business, switchBusiness } = useProvider();
  const [refusal, setRefusal] = useState<string | null>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void (async () => {
      try {
        const link = await apiFetch<ProviderBookingLink>(bookingLinkPath(token));
        const path = `/provider/bookings/${link.bookingId}`;
        if (link.businessId === business.businessId) router.replace(`/${locale}${path}`);
        else switchBusiness(link.businessId, { path, replace: true });
      } catch (error) {
        setRefusal(bookingRefusal(t, locale, error));
      }
    })();
  }, [business.businessId, locale, router, switchBusiness, t, token]);

  return refusal ? (
    <div className="card" role="alert">
      <p>{refusal}</p>
    </div>
  ) : (
    <p className="muted" role="status">
      {t("opening")}
    </p>
  );
}
