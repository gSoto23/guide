"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/**
 * `/{locale}/admin` opens «Comercios y ofertas» until Resumen exists (spec 027 FR-007). A client
 * redirect, so it runs only inside the admin gate and tells no one else the portal is here.
 */
export default function AdminHome() {
  const router = useRouter();
  const { locale } = useParams<{ locale: string }>();
  useEffect(() => {
    router.replace(`/${locale}/admin/businesses`);
  }, [locale, router]);
  return null;
}
