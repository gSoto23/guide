import { describe, expect, it } from "vitest";
import { questionKey } from "../../src/questions/key.js";

/**
 * The fixed list (spec 035 R11): apps/api/test/integration/questions.test.ts seeds the same
 * inputs and expects the SQL key to give the same keys. Change both together.
 */
const CASES: readonly (readonly [string | null, string | null])[] = [
  ["¿Tienen un adaptador de enchufe para Europa?", "tienen un adaptador de enchufe para europa"],
  ["tienen un adaptador de enchufe para europa", "tienen un adaptador de enchufe para europa"],
  [
    "  ¡¿TIENEN un   adaptador... de enchufe, para EUROPA?!  ",
    "tienen un adaptador de enchufe para europa",
  ],
  ["¿Dónde está la farmacia más cercana?", "donde esta la farmacia mas cercana"],
  ["ÁÀÂÄ éèêë ÍÌÎÏ óòôö ÚÙÛÜ", "aaaa eeee iiii oooo uuuu"],
  ["¿Hay pingüinos? Ñandú, Çedilla", "hay pinguinos nandu cedilla"],
  ["Is there a hair-dryer?\nThanks!", "is there a hair dryer thanks"],
  ["What's the Wi-Fi password? 🙏", "what s the wi fi password"],
  ["«Check-out» a las 11:00 — ¿se puede tarde?", "check out a las 11 00 se puede tarde"],
  ["Hay\u00a0toallas\tde\u00a0playa", "hay toallas de playa"],
  [" \n\t ", null],
  ["¿?¡! ...", null],
  [null, null],
];

describe("questionKey (spec 035 R11)", () => {
  it("gives the fixed list's keys", () => {
    for (const [input, key] of CASES) expect(questionKey(input), String(input)).toBe(key);
    // A guest message is never empty (chat_message_body_length), but the key still says no text.
    expect(questionKey("")).toBeNull();
  });

  it("puts the same question asked two ways in one group", () => {
    expect(questionKey("¿Tienen un adaptador de enchufe para Europa?")).toBe(
      questionKey("tienen un adaptador de enchufe para europa"),
    );
    expect(questionKey("¿Hay farmacia cerca?")).not.toBe(questionKey("¿Hay playa cerca?"));
  });
});
