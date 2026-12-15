"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A modal dialog on the browser's own `<dialog>` with `showModal()`. It opens in the top layer,
 * over the page wherever it is rendered, so it is on screen at any scroll position and phone size
 * (a dialog drawn at the foot of a long page looked dead on a phone). The page behind is inert.
 * Focus goes to its title; Escape asks to close it, like «Cancelar»; when it closes, focus returns
 * to the control that opened it unless the caller moved focus on (WCAG 2.4.3, 2.4.11).
 */
export function Modal({
  titleId,
  onClose,
  busy = false,
  modal = true,
  className,
  children,
}: {
  /** The id of the dialog's heading (with `tabIndex={-1}`): it names the dialog and gets focus. */
  titleId: string;
  /** Escape calls this; the caller closes the dialog by no longer rendering it. */
  onClose: () => void;
  /**
   * While true, Escape and the browser's close requests are ignored, and a dialog the browser
   * closed anyway opens again: a passkey prompt or a check is under way. The caller's own
   * «Cancelar» still closes it.
   */
  busy?: boolean;
  /**
   * While false, the dialog stays open but isn't modal: no backdrop, and the page around it works.
   * A passkey picker that a password manager (LastPass, 1Password, Bitwarden) draws into the page
   * instead of the browser's own window can only be clicked then (staging, 2026-12-14).
   */
  modal?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  const busyNow = useRef(busy);
  const modalNow = useRef(modal);
  const asked = useRef(false);

  useEffect(() => {
    close.current = onClose;
    busyNow.current = busy;
  });

  // A layout effect: it closes the dialog during the commit that removes it, before any focus a
  // caller moves on in the next frame (`focusSoon`), and while the dialog is still connected.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    asked.current = false;
    present(element, modalNow.current);
    element.querySelector<HTMLElement>(`#${CSS.escape(titleId)}`)?.focus();
    return () => {
      // Closed by the caller: the `close` event this fires must not ask again.
      asked.current = true;
      element.close();
      const focused = document.activeElement;
      const lost = !focused || focused === document.body || element.contains(focused);
      if (opener?.isConnected && lost) opener.focus();
    };
  }, [titleId]);

  // Switching modes closes and opens the dialog again; the `close` event this fires finds it open.
  useLayoutEffect(() => {
    modalNow.current = modal;
    const element = dialog.current;
    if (!element?.open || !present(element, modal)) return;
    if (!element.contains(document.activeElement)) {
      element.querySelector<HTMLElement>(`#${CSS.escape(titleId)}`)?.focus();
    }
  }, [modal, titleId]);

  function requestClose() {
    if (asked.current) return;
    if (busyNow.current) {
      if (dialog.current && !dialog.current.open) present(dialog.current, modalNow.current);
      return;
    }
    asked.current = true;
    close.current();
  }

  return (
    <dialog
      ref={dialog}
      className={className ? `modal ${className}` : "modal"}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // React state decides when it closes; a browser that will not wait closes it anyway,
        // which `onClose` reports the same way.
        event.preventDefault();
        requestClose();
      }}
      onClose={() => {
        // The `close` event comes a moment later: one left over from a dialog opened again since
        // (React runs effects twice in development) finds it open and is not a request.
        if (!dialog.current?.open) requestClose();
      }}
    >
      {children}
    </dialog>
  );
}

/** What `present` needs of a `<dialog>`. */
interface DialogLike {
  readonly open: boolean;
  close(): void;
  show(): void;
  showModal(): void;
  matches(selector: string): boolean;
}

/**
 * Opens the dialog as a modal, or as a plain dialog while `modal` is false; one open in the other
 * mode is closed first, since a dialog can't change modes while open. Returns whether it changed.
 */
export function present(element: DialogLike, modal: boolean): boolean {
  if (element.open && element.matches(":modal") === modal) return false;
  if (element.open) element.close();
  if (modal) element.showModal();
  else element.show();
  return true;
}
