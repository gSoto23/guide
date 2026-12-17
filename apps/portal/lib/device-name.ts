import { useTranslations } from "next-intl";
import type { DeviceParts } from "@guidesk/domain";

export interface DeviceWords {
  /** «Chrome en macOS». */
  device: (browser: string, os: string) => string;
  /** The word for a browser we can't name. */
  browser: string;
  unknown: string;
}

export function deviceName({ browser, os }: DeviceParts, words: DeviceWords): string {
  if (!os) return browser ?? words.unknown;
  return words.device(browser ?? words.browser, os);
}

/** Names a device in the page's language: the open sessions and the security log. */
export function useDeviceName(): (parts: DeviceParts) => string {
  const t = useTranslations("security");
  return (parts) =>
    deviceName(parts, {
      device: (browser, os) => t("device", { browser, os }),
      browser: t("browser"),
      unknown: t("unknownDevice"),
    });
}
