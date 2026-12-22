import type { ReactNode } from "react";

/** Label and value rows in a card: «El huésped paga ₡14 400», «Gana 16 puntos»… */
export function SumRows({
  rows,
  className,
}: {
  rows: ReadonlyArray<{ label: ReactNode; value: ReactNode }>;
  className?: string;
}) {
  return (
    <dl className={className ? `provider-sum-rows ${className}` : "provider-sum-rows"}>
      {rows.map((row, index) => (
        <div key={index}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
