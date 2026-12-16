import type { ReactNode } from "react";

/** The rows of «Ajustes» (founder 2026-12-16): one white card, one line per setting. */
export function SettingRows({
  children,
  label,
  labelledBy,
}: {
  children: ReactNode;
  label?: string;
  labelledBy?: string;
}) {
  return (
    <ul className="setting-rows" aria-label={label} aria-labelledby={labelledBy}>
      {children}
    </ul>
  );
}

/**
 * One setting: its name, its current value and its action. The editor (`children`) opens under the
 * row at full width.
 */
export function SettingRow({
  title,
  value,
  action,
  children,
}: {
  title: ReactNode;
  value?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="setting-row">
      <div className="setting-text">
        <strong>{title}</strong>
        {value ? <span className="muted">{value}</span> : null}
      </div>
      {action ? <div className="setting-action">{action}</div> : null}
      {children ? <div className="setting-editor">{children}</div> : null}
    </li>
  );
}
