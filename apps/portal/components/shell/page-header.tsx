import type { ReactNode } from "react";
import { BackLink } from "./back-link";

/**
 * The header of every portal page (feature 015 FR-007; spec 035 FR-015): a back control when the
 * page has a real parent, the title, an optional help line, and the page's actions at the end on
 * wide screens.
 */
export function PageHeader({
  title,
  titleId,
  help,
  action,
  back,
}: {
  title: ReactNode;
  titleId?: string;
  help?: ReactNode;
  action?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {back ? <BackLink href={back.href} label={back.label} /> : null}
        <h1 id={titleId}>{title}</h1>
        {help ? <p className="page-header-help">{help}</p> : null}
      </div>
      {action ? <div className="page-header-action">{action}</div> : null}
    </header>
  );
}
