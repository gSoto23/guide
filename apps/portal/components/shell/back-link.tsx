import Link from "next/link";

/**
 * The one back control (spec 035 FR-016): «‹ {parent}» above a sub-page's title, only when the
 * page has a real parent (never a sibling tab). The chevron is drawn by `.back-link`, so labels
 * carry no «‹» of their own.
 */
export function BackLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  return (
    <Link href={href} className={className ? `back-link ${className}` : "back-link"}>
      {label}
    </Link>
  );
}
