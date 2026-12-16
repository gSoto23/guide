import Link from "next/link";
import type { ReactNode } from "react";

export interface StatTileProps {
  label: string;
  value: ReactNode;
  /** The period the number covers, such as «últimos 30 días» (spec 035 FR-028). */
  period?: string;
  /** A tile that opens its filtered list is one link. */
  href?: string;
  /** A line under the number, such as «3 de 4 estadías abrieron la guía»; never in a linked tile. */
  detail?: ReactNode;
}

/**
 * One number summary (spec 035 FR-023): label, value and an optional period, about 96 px tall on
 * desktop and 80 px on a phone. Every KPI of the host and admin portals uses it.
 */
export function StatTile({ label, value, period, href, detail }: StatTileProps) {
  const body = (
    <>
      <p className="stat-tile-label">{label}</p>
      <p className="stat-tile-value">{value}</p>
      {period ? <p className="stat-tile-period">{period}</p> : null}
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

/** Tiles two per row on a phone and in one row on desktop. */
export function StatTiles({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className="stat-tiles" aria-label={label}>
      {children}
    </ul>
  );
}
