import * as Sentry from "@sentry/node";
import { MINIMAL_DATA_COLLECTION, scrubBreadcrumb, scrubEvent, stripQuery } from "./scrub.js";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";

export * from "./scrub.js";

let sdk: NodeSDK | undefined;

/**
 * Addresses that carry a secret, so they are never traced: OAuth callbacks (one-time codes in the
 * query), public invitations (the token in the path, T103), and the payment gateway's card return
 * (the card's token in the query, spec 034b research R4).
 */
const UNTRACED_PATHS = [
  "/api/auth/callback",
  "/api/v1/invitations/",
  "/api/v1/billing/card-return/",
] as const;

export function isUntracedPath(url: string | undefined): boolean {
  return url !== undefined && UNTRACED_PATHS.some((path) => url.startsWith(path));
}

/** Starts OpenTelemetry and Sentry when configured (T025). Import before anything else. */
export function initObservability(serviceName: string): void {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV ?? "development",
      dataCollection: MINIMAL_DATA_COLLECTION,
      enhanceFetchErrorMessages: false,
      beforeSend: (event) => scrubEvent(event),
      beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
      beforeSendTransaction: (event) => {
        if (event.request?.url) event.request = { url: stripQuery(event.request.url) };
        else delete event.request;
        delete event.extra;
        return event;
      },
    });
  }
  if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    sdk = new NodeSDK({
      serviceName,
      traceExporter: new OTLPTraceExporter(),
      instrumentations: [
        getNodeAutoInstrumentations({
          "@opentelemetry/instrumentation-fs": { enabled: false },
          "@opentelemetry/instrumentation-http": {
            ignoreIncomingRequestHook: (request) => isUntracedPath(request.url),
          },
        }),
      ],
    });
    sdk.start();
  }
}

export async function shutdownObservability(): Promise<void> {
  await Promise.allSettled([sdk?.shutdown(), Sentry.close(2000)]);
}

/**
 * An operational alert (feature 005 FR-032): an error event in Sentry when it is configured, and a
 * line on stderr for the log alarms. Tags are short codes and numbers only, never personal data.
 */
export function reportAlert(name: string, tags: Record<string, string | number>): void {
  console.error(`[alert] ${name} ${JSON.stringify(tags)}`);
  Sentry.captureMessage(name, { level: "error", tags });
}
