"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import type { SupportAccessView } from "@guidesk/contracts";
import { apiFetch, SUPPORT_CLOSED_EVENT } from "@/lib/api";
import { enterSignedIn } from "@/lib/full-load";
import { useMeContext } from "@/lib/me-context";
import { minutesLeft, supportPathOpen } from "@/lib/support";

/** The minutes left in the open support access, ticking every 15 seconds; null outside one. */
function useMinutesLeft(support: SupportAccessView | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!support) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [support]);
  return support ? minutesLeft(support.expiresAt, now) : null;
}

/** Admin «Cuentas» with this account open, where «Salir» and «Volver a Admin» lead. */
function adminAccount(locale: string, workspaceId: string): string {
  return `/${locale}/admin/accounts?account=${encodeURIComponent(workspaceId)}`;
}

/**
 * Spec 047 FR-B06: the banner's height as `--support-banner-height` on the shell, so the phone's
 * top bar and the computer's side menu stick below the banner instead of under it.
 */
function useBannerHeight(banner: RefObject<HTMLDivElement | null>, shown: boolean): void {
  useEffect(() => {
    const element = banner.current;
    const shell = element?.closest<HTMLElement>(".app-shell");
    if (!element || !shell) return;
    const measure = () =>
      shell.style.setProperty("--support-banner-height", `${element.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      shell.style.removeProperty("--support-banner-height");
    };
  }, [banner, shown]);
}

/**
 * Drawing 4's banner (spec 046 FR-C31): whose account this is, the minutes left, and «Salir», which
 * ends the access and goes back to Admin. It shows only during a support access.
 */
export function SupportBanner({ locale }: { locale: string }) {
  const t = useTranslations("support");
  const support = useMeContext()?.me?.support ?? null;
  const left = useMinutesLeft(support);
  const [leaving, setLeaving] = useState(false);
  const banner = useRef<HTMLDivElement>(null);
  useBannerHeight(banner, Boolean(support && left !== null));
  if (!support || left === null) return null;

  async function exit() {
    if (!support) return;
    setLeaving(true);
    try {
      await apiFetch("/api/v1/admin/support-access/exit", { method: "POST" });
    } catch {
      // Already over, or the API is unreachable: the access ends at its time either way.
    }
    enterSignedIn(adminAccount(locale, support.workspaceId));
  }

  return (
    <div ref={banner} className="support-banner" role="region" aria-label={t("bannerLabel")}>
      <p>
        {t.rich("banner", {
          name: support.workspaceName,
          minutes: left,
          b: (chunks) => <strong>{chunks}</strong>,
        })}
      </p>
      <button
        type="button"
        className="button-link support-exit"
        disabled={leaving}
        onClick={() => void exit()}
      >
        {t("exit")}
      </button>
    </div>
  );
}

/**
 * The page in support mode (FR-C32, FR-C33): once the access is over, by its time or because the
 * API says so, «Se terminó el tiempo de soporte.»; on a page support may not open, the not-found
 * state inside the shell, so the banner and «Salir» stay. Outside support, the page as it is.
 */
export function SupportGate({ locale, children }: { locale: string; children: ReactNode }) {
  const support = useMeContext()?.me?.support ?? null;
  const left = useMinutesLeft(support);
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const onClosed = () => setClosed(true);
    window.addEventListener(SUPPORT_CLOSED_EVENT, onClosed);
    return () => window.removeEventListener(SUPPORT_CLOSED_EVENT, onClosed);
  }, []);

  // «Extras» in the support menu is the catalog; the requests page holds guest data.
  const requests = pathname === `/${locale}/extras`;
  useEffect(() => {
    if (support && requests) router.replace(`/${locale}/extras/catalog`);
  }, [support, requests, locale, router]);

  if (!support) return children;
  if (closed || left === 0)
    return <SupportEnded locale={locale} workspaceId={support.workspaceId} />;
  if (requests) return null;
  if (!supportPathOpen(pathname)) return <SupportNotFound locale={locale} />;
  return children;
}

function SupportEnded({ locale, workspaceId }: { locale: string; workspaceId: string }) {
  const t = useTranslations("support");
  return (
    <main className="support-ended">
      <h1 tabIndex={-1}>{t("ended")}</h1>
      <a className="button button-primary" href={adminAccount(locale, workspaceId)}>
        {t("backToAdmin")}
      </a>
    </main>
  );
}

function SupportNotFound({ locale }: { locale: string }) {
  const errors = useTranslations("errors");
  const nav = useTranslations("workspace.nav");
  return (
    <main className="support-ended">
      <h1>{errors("not_found")}</h1>
      <Link className="button button-secondary" href={`/${locale}/properties`}>
        {nav("properties")}
      </Link>
    </main>
  );
}
