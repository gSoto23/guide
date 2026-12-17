"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { chevronDown, Icon } from "@guidesk/ui";
import { useConfirm, type ConfirmOptions } from "@/components/confirm-dialog";

export type RowMenuItem =
  | {
      label: string;
      onSelect: () => void | Promise<void>;
      /** A destructive action: red, and asks with the app's dialog first (spec 035 FR-003). */
      danger?: boolean;
      confirm?: ConfirmOptions;
      disabled?: boolean;
    }
  /** A link; with `download`, to a file. */
  | { label: string; href: string; download?: boolean };

/** The item a key moves to in a menu of `count` items, or null for a key the menu ignores. */
export function menuIndex(key: string, current: number, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return (current + 1) % count;
  if (key === "ArrowUp") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** Whether the menu opens upward: only when it would leave the viewport and fits above. */
export function opensUp(
  trigger: { top: number; bottom: number },
  menuHeight: number,
  viewport: number,
) {
  return trigger.bottom + menuHeight > viewport && trigger.top - menuHeight >= 0;
}

/**
 * The «…» menu of a row or a header (spec 035 R2): a button that opens a `menu` of actions and
 * links. Arrow keys, Home and End move between the items; Escape, Tab or a click outside close it
 * and the focus goes back to the button. It opens downward and flips up only when it would leave
 * the screen. Destructive items are red and confirm first.
 */
export function RowMenu({
  label,
  items,
  text = "…",
  look = "quiet",
  className,
}: {
  /** The accessible name, such as «Más acciones de Casa Azul». */
  label: string;
  items: RowMenuItem[];
  /** The visible text of the button; «…» by default. */
  text?: string;
  /** «secondary» outlines the button and adds an arrow, for a named menu such as «Descargar QR». */
  look?: "quiet" | "secondary";
  className?: string;
}) {
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const entries = () =>
    Array.from(
      list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [],
    );

  useLayoutEffect(() => {
    if (!open || !button.current || !list.current) return;
    setUp(
      opensUp(
        button.current.getBoundingClientRect(),
        list.current.offsetHeight,
        window.innerHeight,
      ),
    );
    entries()[0]?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const click = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!list.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, [open]);

  function close(focus: boolean) {
    setOpen(false);
    if (focus) button.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      close(false);
      return;
    }
    const all = entries();
    const next = menuIndex(
      event.key,
      all.indexOf(document.activeElement as HTMLElement),
      all.length,
    );
    if (next === null) return;
    event.preventDefault();
    all[next]?.focus();
  }

  async function choose(item: Extract<RowMenuItem, { onSelect: unknown }>) {
    close(true);
    if (item.confirm && !(await ask({ danger: item.danger, ...item.confirm }))) return;
    await item.onSelect();
  }

  return (
    <div className={className ? `row-menu ${className}` : "row-menu"}>
      <button
        ref={button}
        type="button"
        className={`button button-${look} row-menu-button`}
        aria-label={text === "…" ? label : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
      >
        {text === "…" ? <span aria-hidden="true">…</span> : text}
        {look === "secondary" && <Icon data={chevronDown} />}
      </button>
      <ul
        ref={list}
        id={id}
        role="menu"
        aria-label={label}
        className={up ? "row-menu-list row-menu-up" : "row-menu-list"}
        hidden={!open}
        onKeyDown={onKeyDown}
      >
        {items.map((item) => (
          <li key={item.label} role="none">
            {"href" in item && item.download ? (
              <a
                role="menuitem"
                tabIndex={-1}
                href={item.href}
                download
                onClick={() => close(true)}
              >
                {item.label}
              </a>
            ) : "href" in item ? (
              <Link role="menuitem" tabIndex={-1} href={item.href} onClick={() => setOpen(false)}>
                {item.label}
              </Link>
            ) : (
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={item.danger ? "row-menu-item is-danger" : "row-menu-item"}
                disabled={item.disabled}
                onClick={() => void choose(item)}
              >
                {item.label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
