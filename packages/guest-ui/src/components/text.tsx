import type { ReactNode } from "react";

/**
 * Text with each hyphenated word kept on one line («check-in», «Wi-Fi»): browsers may break after
 * a hyphen, and CI's wider Linux fonts did at 375 px (#104 audit B2; spec 036b FR-039). The text
 * stays as it is, so a link's name doesn't change.
 */
export function wholeWords(title: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let text = "";
  // A linear split on spaces, kept in the parts (#104 audit B3: no backtracking pattern). Plain
  // words stay one text node, so the markup has no `<!-- -->` between them.
  title.split(/(\s+)/).forEach((part, index) => {
    if (!part.includes("-")) {
      text += part;
      return;
    }
    if (text) nodes.push(text);
    text = "";
    nodes.push(
      <span key={index} className="whole-word">
        {part}
      </span>,
    );
  });
  if (text) nodes.push(text);
  return nodes;
}
