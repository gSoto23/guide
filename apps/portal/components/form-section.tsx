import { useId, type ReactNode } from "react";

interface FormSectionProps {
  title: string;
  description?: ReactNode;
  disabled?: boolean;
  children: ReactNode;
}

/**
 * One part of a long form: its title and description beside its fields from 1024 px, above them
 * on a phone, with the fields in a white card (spec 036a FR-021, research R5).
 */
export function FormSection({ title, description, disabled, children }: FormSectionProps) {
  const titleId = useId();
  return (
    <section className="form-section" aria-labelledby={titleId}>
      <div className="form-section-head">
        <h2 id={titleId}>{title}</h2>
        {description ? <p className="muted">{description}</p> : null}
      </div>
      <fieldset className="form-section-fields" disabled={disabled}>
        <legend className="visually-hidden">{title}</legend>
        {children}
      </fieldset>
    </section>
  );
}
