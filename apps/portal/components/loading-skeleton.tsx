/**
 * A placeholder while a page loads (feature 023 FR-012): soft gray bars in the shape of the
 * content to come, instead of a "Loading…" line. The text stays for screen readers in a status
 * region, so the page still says it is loading.
 */
export function LoadingSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div className="skeleton" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="skeleton-bar" aria-hidden="true" />
      ))}
    </div>
  );
}
