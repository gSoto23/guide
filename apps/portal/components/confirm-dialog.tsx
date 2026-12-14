"use client";

import { createContext, useContext, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Modal } from "./modal";

export interface ConfirmOptions {
  title: string;
  body?: string;
  /** The action's name on its button, such as «Quitar»; never a bare «Aceptar». */
  action: string;
  /** A destructive action: the dialog and its button take the danger tone. */
  danger?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

/**
 * The app's own confirmation (spec 032c FR-026, research R7) instead of the browser's
 * `window.confirm`: a modal on {@link Modal} with a title, an optional body, «Cancelar» and the
 * named action. Escape and «Cancelar» answer no; focus returns to the control that asked.
 */
export function ConfirmDialog({
  options,
  onAnswer,
}: {
  options: ConfirmOptions;
  onAnswer: (confirmed: boolean) => void;
}) {
  const common = useTranslations("common");
  const titleId = useId();
  return (
    <Modal
      titleId={titleId}
      onClose={() => onAnswer(false)}
      className={options.danger ? "danger-zone" : undefined}
    >
      <h2 id={titleId} tabIndex={-1}>
        {options.title}
      </h2>
      {options.body ? <p>{options.body}</p> : null}
      <div className="actions">
        <button
          type="button"
          className={options.danger ? "button button-danger" : "button button-primary"}
          onClick={() => onAnswer(true)}
        >
          {options.action}
        </button>
        <button type="button" className="button button-secondary" onClick={() => onAnswer(false)}>
          {common("cancel")}
        </button>
      </div>
    </Modal>
  );
}

/**
 * One question at a time: `ask` shows it and resolves with the answer; a second question replaces
 * an unanswered one, which counts as a no.
 */
export function confirmQueue(show: (options: ConfirmOptions | null) => void) {
  let pending: ((confirmed: boolean) => void) | null = null;
  return {
    ask: (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        pending?.(false);
        pending = resolve;
        show(options);
      }),
    answer: (confirmed: boolean) => {
      const resolve = pending;
      pending = null;
      show(null);
      resolve?.(confirmed);
    },
  };
}

/** Holds the one open confirmation of the signed-in screens. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<ConfirmOptions | null>(null);
  const queue = useMemo(() => confirmQueue(setOpen), []);
  return (
    <ConfirmContext.Provider value={queue.ask}>
      {children}
      {open ? <ConfirmDialog options={open} onAnswer={queue.answer} /> : null}
    </ConfirmContext.Provider>
  );
}

/** Asks with the app's dialog; resolves `true` on the action, `false` on «Cancelar» or Escape. */
export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm needs a ConfirmProvider");
  return confirm;
}
