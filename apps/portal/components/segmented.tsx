"use client";

/** A few choices in one track, the chosen one pressed. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { key: T; name: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(({ key, name }) => (
        <button
          key={key}
          type="button"
          className="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
