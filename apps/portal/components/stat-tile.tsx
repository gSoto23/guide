import Link from "next/link";
import type { ReactNode } from "react";

export interface StatTileProps {
  label: string;
  value: ReactNode;
  /**
   * The line under the number: the period it covers, such as «últimos 30 días» (spec 035 FR-028),
   * or what it means today, such as «Próxima: jue 24 dic» (spec 038 FR-012).
   */
  period?: string;
  /** The line is a deadline, in the warning color. */
  due?: boolean;
  /** A tile that opens its filtered list is one link. */
  href?: string;
  /** A line under the number, such as «3 de 4 estadías abrieron la guía»; never in a linked tile. */
  detail?: ReactNode;
}

/**
 * One number summary (spec 035 FR-023): label, value and an optional period, about 96 px tall on
 * desktop and 80 px on a phone. Every KPI of the host and admin portals uses it.
 */
export function StatTile({ label, value, period, due, href, detail }: StatTileProps) {
  const body = (
    <>
      <p className="stat-tile-label">{label}</p>
      <p className="stat-tile-value">{value}</p>
      {period ? (
        <p className={due ? "stat-tile-period stat-tile-due" : "stat-tile-period"}>{period}</p>
      ) : null}
      {detail ? <p className="stat-tile-detail">{detail}</p> : null}
    </>
  );
  return (
    <li className="stat-tile">
      {href ? (
        <Link className="stat-tile-body" href={href}>
          {body}
        </Link>
      ) : (
        <div className="stat-tile-body">{body}</div>
      )}
    </li>
  );
}

/**
 * Tiles two per row on a phone and in one row on desktop; `roomy` ones open a page (spec 038);
 * `joined` ones share one white band with lines between them on desktop (spec 039, admin drawings).
 */
export function StatTiles({
  label,
  roomy,
  joined,
  children,
}: {
  label?: string;
  roomy?: boolean;
  joined?: boolean;
  children: ReactNode;
}) {
  const className = [
    "stat-tiles",
    roomy ? "stat-tiles-roomy" : null,
    joined ? "stat-tiles-joined" : null,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <ul className={className} aria-label={label}>
      {children}
    </ul>
  );
}
