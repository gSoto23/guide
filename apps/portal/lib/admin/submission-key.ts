import { useRef } from "react";

/**
 * An Idempotency-Key per submission (spec 027 review): sending the same body again, after a lost
 * answer or a double click, reuses the key, so the API makes the top-up, business, souvenir or
 * demo account once. A changed body, or `reset()` after a success, starts a new key.
 */
export function useSubmissionKey(): {
  headersFor: (body: unknown) => { "idempotency-key": string };
  reset: () => void;
} {
  const current = useRef<{ body: string; key: string } | null>(null);
  return {
    headersFor(body) {
      const text = JSON.stringify(body);
      if (current.current?.body !== text) {
        current.current = { body: text, key: crypto.randomUUID() };
      }
      return { "idempotency-key": current.current.key };
    },
    reset() {
      current.current = null;
    },
  };
}
