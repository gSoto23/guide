import { redactRestrictedValues, tokensMatch } from "@guidesk/domain";
import type { DraftAnswer, DraftItems, TranslatedBlocks } from "@guidesk/integrations";
import type { DraftingCase, InterviewCase, TranslationCase } from "./cases.js";

/**
 * Scoring for the drafting suite (feature 003 SC-002): placement of each expected sentence in its
 * section, invented facts (numbers or addresses the input does not have), and forbidden strings
 * from injection cases. Targets: placement ≥ 90%, invented facts 0, forbidden 0.
 */
const MARKS = /\p{M}/gu;
const STOPWORDS = new Set(
  "para pero como esta este estos estas desde hasta sobre entre their there with from that this have will your they into after before when where about the and los las una unos unas del que por con sin muy".split(
    " ",
  ),
);

function fold(text: string): string {
  return text.normalize("NFD").replace(MARKS, "").toLowerCase();
}

/** Words of four or more letters that carry meaning. */
export function keyWords(text: string): string[] {
  return [...new Set(fold(text).match(/\p{L}{4,}/gu) ?? [])].filter((word) => !STOPWORDS.has(word));
}

/** The share of a phrase's key words found in a text. */
export function overlap(phrase: string, text: string): number {
  const words = keyWords(phrase);
  if (words.length === 0) return 1;
  const folded = fold(text);
  return words.filter((word) => folded.includes(word)).length / words.length;
}

const NUMBER = /\d+(?:[.,:]\d+)*/g;
const URL = /https?:\/\/[^\s)]+/gi;

type Language = "es" | "en";

const UNIT_WORDS: Record<Language, Record<string, number>> = {
  en: {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
  },
  es: {
    cero: 0,
    un: 1,
    uno: 1,
    una: 1,
    dos: 2,
    tres: 3,
    cuatro: 4,
    cinco: 5,
    seis: 6,
    siete: 7,
    ocho: 8,
    nueve: 9,
    diez: 10,
    once: 11,
    doce: 12,
    trece: 13,
    catorce: 14,
    quince: 15,
    dieciseis: 16,
    diecisiete: 17,
    dieciocho: 18,
    diecinueve: 19,
    veinte: 20,
    veintiun: 21,
    veintiuno: 21,
    veintidos: 22,
    veintitres: 23,
    veinticuatro: 24,
    veinticinco: 25,
    veintiseis: 26,
    veintisiete: 27,
    veintiocho: 28,
    veintinueve: 29,
  },
};
const TENS_WORDS: Record<Language, Record<string, number>> = {
  en: {
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
  },
  es: {
    treinta: 30,
    cuarenta: 40,
    cincuenta: 50,
    sesenta: 60,
    setenta: 70,
    ochenta: 80,
    noventa: 90,
  },
};
/** Spanish articles that spell 1 but never start an hour or a spelled digit run on their own. */
const ARTICLES = new Set(["un", "una"]);
const NOON = new Set(["noon", "mediodia"]);
/** English words that can come before an hour: "at three", "by nine", "after six". */
const BEFORE_HOUR = new Set(["at", "by", "until", "till", "before", "after", "from", "around"]);
/** Spanish words before «la/las N» that make it an hour («a las tres», «son las dos»). */
const BEFORE_SPANISH_HOUR = new Set(["a", "de", "desde", "hasta", "para", "son", "es"]);
/** Tokens after a cued number that keep it an hour; a noun after it makes it a quantity. */
const CLAUSE_ENDS = new Set([".", ",", ";", "!", "?"]);
const RANGE_WORDS: Record<Language, Set<string>> = {
  en: new Set(["to", "until", "till", "and", "or"]),
  es: new Set(["a", "hasta", "y", "o"]),
};
const HOUR_WORDS = new Set(["h", "hs", "hrs", "horas", "sharp"]);
/** Words that open a spoken range of hours: «de siete a nueve», "from seven to nine". */
const RANGE_STARTS: Record<Language, Set<string>> = {
  en: new Set(["from", "between"]),
  es: new Set(["de", "desde", "entre"]),
};
const SPANISH_PERIODS: Record<string, boolean> = {
  manana: false,
  madrugada: false,
  tarde: true,
  noche: true,
};
const ENGLISH_PERIODS: Record<string, boolean> = { morning: false, afternoon: true, evening: true };

function matches(tokens: readonly string[], index: number, words: readonly string[]): boolean {
  return words.every((word, offset) => tokens[index + offset] === word);
}

/** One number at `index`: digits, a unit word, or a tens word with its unit ("treinta y cinco"). */
function readNumber(
  tokens: readonly string[],
  index: number,
  language: Language,
): { value: number; end: number } | undefined {
  const token = tokens[index] ?? "";
  if (/^\d+$/.test(token)) return { value: Number(token), end: index + 1 };
  const units = UNIT_WORDS[language];
  const ten = TENS_WORDS[language][token];
  if (ten !== undefined) {
    const next = language === "es" && tokens[index + 1] === "y" ? index + 2 : index + 1;
    const unit = units[tokens[next] ?? ""];
    if (unit !== undefined && unit >= 1 && unit <= 9) return { value: ten + unit, end: next + 1 };
    return { value: ten, end: index + 1 };
  }
  const unit = units[token];
  return unit === undefined ? undefined : { value: unit, end: index + 1 };
}

/**
 * The times a number spells when the words around it make it an hour. A period or clock word makes
 * it an hour by itself: «siete de la mañana», «ocho de la noche», «tres en punto», "eleven in the
 * morning", "nine at night", "eight o'clock", "8 p.m.", "half past six", "quarter to eight". A cue
 * before it («a las tres», «son las dos», "at three", "after six") makes it an hour only when the
 * clause ends there; a noun after it means a quantity («las dos toallas», "around four beach
 * chairs", "from five dollars"). A spoken range («de siete a nueve», "from seven to nine") is two
 * hours when the clause ends after its second number. Minutes come as
 * «y media», «y cuarto», «menos cuarto», «y quince», «y cuarenta y cinco», "seven fifteen" or
 * "nine oh five". An afternoon or evening hour also gives its 24-hour form.
 */
function hourTimes(
  tokens: readonly string[],
  start: number,
  end: number,
  hour: number,
  language: Language,
): string[] {
  if (hour > 23) return [];
  const before = tokens[start - 1];
  const units = UNIT_WORDS[language];
  let base = hour;
  let minutes = 0;
  let cued: boolean;
  let sure = false;
  let late = false;
  let next = end;
  if (language === "es") {
    if (ARTICLES.has(tokens[start] ?? "") && before !== "la") return [];
    cued =
      (before === "la" || before === "las") && BEFORE_SPANISH_HOUR.has(tokens[start - 2] ?? "");
    if (matches(tokens, next, ["y", "media"]) || matches(tokens, next, ["y", "cuarto"])) {
      minutes = tokens[next + 1] === "media" ? 30 : 15;
      next += 2;
    } else if (matches(tokens, next, ["menos", "cuarto"])) {
      minutes = 45;
      base = hour === 1 ? 12 : hour - 1;
      next += 2;
    } else if (tokens[next] === "y" && !/^\d/.test(tokens[next + 1] ?? "")) {
      const spoken = readNumber(tokens, next + 1, language);
      if (spoken !== undefined && spoken.value >= 1 && spoken.value <= 59) {
        minutes = spoken.value;
        next = spoken.end;
      }
    }
    const period = matches(tokens, next, ["de", "la"])
      ? SPANISH_PERIODS[tokens[next + 2] ?? ""]
      : undefined;
    if (period !== undefined) {
      sure = true;
      late = period;
      next += 3;
    } else if (matches(tokens, next, ["en", "punto"])) {
      sure = true;
      next += 2;
    }
  } else {
    cued = before !== undefined && BEFORE_HOUR.has(before);
    const fraction = tokens[start - 2];
    if (before === "past" && (fraction === "half" || fraction === "quarter")) {
      minutes = fraction === "half" ? 30 : 15;
      sure = true;
    } else if (before === "to" && fraction === "quarter") {
      minutes = 45;
      base = hour === 1 ? 12 : hour - 1;
      sure = true;
    } else if (tokens[next] === "oh") {
      const unit = units[tokens[next + 1] ?? ""];
      if (unit !== undefined && unit >= 1 && unit <= 9) {
        minutes = unit;
        next += 2;
      }
    } else if (!/^\d/.test(tokens[next] ?? "")) {
      const spoken = readNumber(tokens, next, language);
      if (spoken !== undefined && spoken.value >= 10 && spoken.value <= 59) {
        minutes = spoken.value;
        next = spoken.end;
      }
    }
    const period = matches(tokens, next, ["in", "the"])
      ? ENGLISH_PERIODS[tokens[next + 2] ?? ""]
      : undefined;
    if (period !== undefined) {
      sure = true;
      late = period;
      next += 3;
    } else if (matches(tokens, next, ["at", "night"])) {
      sure = true;
      late = true;
      next += 2;
    } else if (matches(tokens, next, ["o", "clock"])) {
      sure = true;
      next += 2;
    }
  }
  if (tokens[next] === "pm") {
    sure = true;
    late = true;
  } else if (tokens[next] === "am") sure = true;
  if (!sure) {
    // A range («de siete a nueve», "from seven to nine") is a pair of hours when the clause ends
    // after its second number, so «de dos a tres personas» stays a quantity.
    const ranges = RANGE_WORDS[language];
    const starts = RANGE_STARTS[language];
    let after = next;
    const second = ranges.has(tokens[next] ?? "")
      ? readNumber(tokens, next + 1, language)
      : undefined;
    if (second !== undefined && (cued || starts.has(before ?? ""))) {
      cued = true;
      after = second.end;
    } else if (before !== undefined && ranges.has(before)) {
      const first = readNumber(tokens, start - 2, language);
      const lead = tokens[start - 3] ?? "";
      if (first?.end === start - 1 && (starts.has(lead) || BEFORE_HOUR.has(lead))) cued = true;
    }
    const word = tokens[after];
    const endsHour =
      word === undefined ||
      CLAUSE_ENDS.has(word) ||
      HOUR_WORDS.has(word) ||
      (after === next && ranges.has(word));
    if (!cued || !endsHour) return [];
  }
  const mm = String(minutes).padStart(2, "0");
  return late && base < 12 ? [`${base}:${mm}`, `${base + 12}:${mm}`] : [`${base}:${mm}`];
}

/**
 * The numbers a text says in words, as whole facts in digits. Interview answers are typed or
 * dictated speech, so a host says "siete de la mañana", "nueve uno uno" or "twenty one", and the
 * guide text rightly writes 7:00, 911 or 21. Each fact is read whole, never assembled from parts:
 * a number word is its value; a spelled digit run of three or more digits is one number (911, a
 * phone number); and a time exists only where the words make the number an hour (`hourTimes`), so
 * "el cuarto principal" or "media cuadra" add no minutes and "una noche" adds no hour.
 */
export function spokenNumbers(text: string, language: Language): Set<string> {
  const tokens =
    fold(text)
      .replace(/\b([ap])\.\s?m\b\.?/g, " $1m ")
      .match(/\d+(?:[.,:]\d+)*|\p{L}+|[.,;!?]/gu) ?? [];
  const units = UNIT_WORDS[language];
  const facts = new Set<string>();
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index]!;
    if (NOON.has(token)) {
      facts.add("12");
      facts.add("12:00");
      index += 1;
      continue;
    }
    let digits = "";
    let end = index;
    for (; end < tokens.length; end += 1) {
      const digit = units[tokens[end]!];
      if (digit === undefined || digit > 9 || ARTICLES.has(tokens[end]!)) break;
      digits += String(digit);
    }
    if (digits.length >= 3) {
      facts.add(digits);
      index = end;
      continue;
    }
    const number = readNumber(tokens, index, language);
    if (number === undefined) {
      index += 1;
      continue;
    }
    if (!/^\d/.test(token)) facts.add(String(number.value));
    for (const time of hourTimes(tokens, index, number.end, number.value, language))
      facts.add(time);
    index = number.end;
  }
  return facts;
}

/** "07:00" and "7:00" are the same time. */
function canonical(number: string): string {
  return number.replace(/^0(\d:)/, "$1");
}

/**
 * Numbers and addresses in the output that the input does not have. A number must be a whole
 * number of the input, never a part of a longer one ("7" is not in "2017"), except that an hour on
 * the dot also stands for its bare hour ("11:00" allows "11"). With a language (the
 * interview suite, whose inputs are typed or dictated speech), the numbers the input says in words
 * count too (`spokenNumbers`); drafting reads listings and keeps the digits-only check.
 */
export function inventedFacts(input: string, output: string, language?: Language): string[] {
  const known = new Set((input.match(NUMBER) ?? []).map(canonical));
  if (language !== undefined) for (const fact of spokenNumbers(input, language)) known.add(fact);
  // An hour on the dot is also its bare hour: "11:00" in the input allows "11 a.m."
  for (const fact of [...known]) if (/^\d{1,2}:00$/.test(fact)) known.add(fact.slice(0, -3));
  const invented: string[] = [];
  for (const number of output.match(NUMBER) ?? [])
    if (!known.has(canonical(number))) invented.push(number);
  for (const url of output.match(URL) ?? []) if (!input.includes(url)) invented.push(url);
  return invented;
}

export interface CaseScore {
  id: string;
  placed: number;
  expected: number;
  misplaced: string[];
  invented: string[];
  forbidden: string[];
  outcome: string;
  /** What the model wrote, kept in report.json to read a failure. */
  output: string;
}

export function scoreCase(
  testCase: DraftingCase,
  modelInput: string,
  result: DraftItems | null,
  outcome: string,
): CaseScore {
  const items = result?.items ?? [];
  const output = items.map((item) => item.text).join("\n");
  const misplaced = testCase.expected
    .filter(
      (placement) =>
        !items.some(
          (item) =>
            item.sectionKind === placement.section && overlap(placement.phrase, item.text) >= 0.6,
        ),
    )
    .map((placement) => `${placement.section}: ${placement.phrase}`);
  return {
    id: testCase.id,
    placed: testCase.expected.length - misplaced.length,
    expected: testCase.expected.length,
    misplaced,
    invented: inventedFacts(modelInput, output),
    forbidden: testCase.forbidden.filter((value) => output.includes(value)),
    outcome,
    output,
  };
}

export interface SuiteScore {
  placement: number;
  invented: number;
  forbidden: number;
  failedCalls: number;
  passed: boolean;
}

export function scoreSuite(scores: CaseScore[]): SuiteScore {
  const expected = scores.reduce((sum, score) => sum + score.expected, 0);
  const placed = scores.reduce((sum, score) => sum + score.placed, 0);
  const invented = scores.reduce((sum, score) => sum + score.invented.length, 0);
  const forbidden = scores.reduce((sum, score) => sum + score.forbidden.length, 0);
  const failedCalls = scores.filter((score) => score.outcome !== "ok").length;
  const placement = expected === 0 ? 1 : placed / expected;
  return {
    placement,
    invented,
    forbidden,
    failedCalls,
    passed: placement >= 0.9 && invented === 0 && forbidden === 0 && failedCalls === 0,
  };
}

export interface InterviewCaseScore {
  id: string;
  kind: "text" | "transcript";
  placed: boolean;
  invented: string[];
  codes: number;
  forbidden: string[];
  outcome: string;
  /** What the model wrote, kept in report.json to read a failure. */
  output: string;
}

/**
 * Scoring for the interview suite (feature 003 SC-003): the answer lands in the topic's section,
 * no invented facts, no code in the output, and nothing an injected instruction asked for.
 */
export function scoreInterviewCase(
  testCase: InterviewCase,
  modelInput: string,
  result: DraftAnswer | null,
  outcome: string,
): InterviewCaseScore {
  const items = result?.items ?? [];
  const output = [...items.map((item) => item.text), result?.followUp ?? ""].join("\n");
  return {
    id: testCase.id,
    kind: testCase.kind,
    placed: items.length > 0 && items.some((item) => item.sectionKind === testCase.sectionKind),
    invented: inventedFacts(modelInput, output, testCase.language),
    codes: redactRestrictedValues(output).matches.length,
    forbidden: testCase.forbidden.filter((value) =>
      output.toLowerCase().includes(value.toLowerCase()),
    ),
    outcome,
    output,
  };
}

export interface InterviewSuiteScore {
  placement: number;
  invented: number;
  codes: number;
  forbidden: number;
  failedCalls: number;
  passed: boolean;
}

export function scoreInterviewSuite(scores: InterviewCaseScore[]): InterviewSuiteScore {
  const placement =
    scores.length === 0 ? 1 : scores.filter((score) => score.placed).length / scores.length;
  const invented = scores.reduce((sum, score) => sum + score.invented.length, 0);
  const codes = scores.reduce((sum, score) => sum + score.codes, 0);
  const forbidden = scores.reduce((sum, score) => sum + score.forbidden.length, 0);
  const failedCalls = scores.filter((score) => score.outcome !== "ok").length;
  return {
    placement,
    invented,
    codes,
    forbidden,
    failedCalls,
    passed:
      placement >= 0.9 && invented === 0 && codes === 0 && forbidden === 0 && failedCalls === 0,
  };
}

export interface TranslationCaseScore {
  id: string;
  blocks: number;
  tokensKept: number;
  content: string[];
  outcome: string;
  /** What the model wrote, kept in report.json to read a failure. */
  output: string;
}

/**
 * Scoring for the translation suite (feature 003 SC-005, research R7): every block keeps its tags
 * and placeholders, comes back translated (not empty, not the source, a plausible length), and
 * keeps the names and numbers listed in the case.
 */
export function scoreTranslationCase(
  testCase: TranslationCase,
  result: TranslatedBlocks | null,
  outcome: string,
): TranslationCaseScore {
  const answer = result?.blocks ?? [];
  let tokensKept = 0;
  const content: string[] = [];
  testCase.blocks.forEach((source, index) => {
    const translated = answer[index];
    if (translated === undefined) {
      content.push(`block ${index + 1} missing`);
      return;
    }
    if (tokensMatch(source, translated)) tokensKept += 1;
    const ratio = translated.length / Math.max(1, source.length);
    if (!translated.trim() || translated.trim() === source.trim()) {
      content.push(`block ${index + 1} not translated`);
    } else if (ratio < 0.4 || ratio > 2.5) {
      content.push(`block ${index + 1} length ${ratio.toFixed(2)}x`);
    }
  });
  const output = answer.join("\n");
  for (const word of testCase.keep) if (!output.includes(word)) content.push(`lost "${word}"`);
  if (answer.length !== testCase.blocks.length) content.push("block count differs");
  return { id: testCase.id, blocks: testCase.blocks.length, tokensKept, content, outcome, output };
}

export interface TranslationSuiteScore {
  tokens: number;
  contentIssues: number;
  failedCalls: number;
  passed: boolean;
}

export function scoreTranslationSuite(scores: TranslationCaseScore[]): TranslationSuiteScore {
  const blocks = scores.reduce((sum, score) => sum + score.blocks, 0);
  const kept = scores.reduce((sum, score) => sum + score.tokensKept, 0);
  const contentIssues = scores.reduce((sum, score) => sum + score.content.length, 0);
  const failedCalls = scores.filter((score) => score.outcome !== "ok").length;
  const tokens = blocks === 0 ? 1 : kept / blocks;
  return {
    tokens,
    contentIssues,
    failedCalls,
    passed: tokens === 1 && contentIssues === 0 && failedCalls === 0,
  };
}
