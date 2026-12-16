/**
 * The key that groups repeated guest questions in Preguntas (spec 035 R11, data-model.md
 * «Question key»): lower case, the Spanish accents folded, every run of characters that are
 * neither letters nor digits (punctuation, ¿ and ¡ included, symbols and whitespace) as one
 * space, trimmed. The API computes the same key in SQL (`translate` + `regexp_replace`); both
 * agree on the fixed list in test/questions/key.test.ts.
 */

const FOLD_FROM = "áàâäéèêëíìîïóòôöúùûüñç";
const FOLD_TO = "aaaaeeeeiiiioooouuuunc";
const SEPARATORS = /[^\p{L}\p{N}]+/gu;

/** `null` for a question with no text: it is a group of its own. */
export function questionKey(body: string | null): string | null {
  if (body === null) return null;
  let folded = "";
  for (const char of body.toLowerCase()) {
    const at = FOLD_FROM.indexOf(char);
    folded += at < 0 ? char : FOLD_TO[at];
  }
  const key = folded.replace(SEPARATORS, " ").trim();
  return key === "" ? null : key;
}
