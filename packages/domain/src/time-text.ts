/**
 * A formatted text whose times stay on one line: «6:54 p. m.» and "6:54 PM" get non-breaking
 * spaces, whatever the runtime puts there (spec 038). Its own module, for the guide's small script.
 */
export function wholeTimes(text: string): string {
  return text.replace(/\d\s[ap](?:\.\s?m\.|m\b)/gi, (time) => time.replace(/\s/g, " "));
}
