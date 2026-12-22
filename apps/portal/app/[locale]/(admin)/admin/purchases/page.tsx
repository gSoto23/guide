"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/**
 * `/{locale}/admin/purchases` opens «Por revisar» (spec 033 FR-008; spec 039 drawing 05). A client
 * redirect, so it runs only inside the admin gate and tells no one else the portal is here.
 */
export default function PurchasesHome() {
  const router = useRouter();
  const { locale } = useParams<{ locale: string }>();
  useEffect(() => {
    router.replace(`/${locale}/admin/purchases/invoices`);
  }, [locale, router]);
  return null;
}
