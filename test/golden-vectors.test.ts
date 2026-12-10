/**
 * Golden vectors for Sail's shared-candidate primitives.
 *
 * These lock today's exact behavior of the encodings, color math and member
 * path checks that Theme Forge Odysseus plans to extract. They are
 * characterization tests: the recorded outputs are what the code does now,
 * including surprising behavior (integer-like keys first, `__proto__`
 * handling), not what it should do. An extraction must reproduce them
 * byte for byte.
 */
import { describe, expect, it } from "vitest";
import { canonicalizeJson, computeSha256 } from "../src/compiler.js";
import { canonicalizeProfile } from "../src/profile.js";
import {
  canonicalizeProfileV2,
  compareUtf8Keys,
  computeCanonicalDigestV2,
  sortKeysUnsignedUtf8,
} from "../src/paired-v2/canonical.js";
import { calculateContrastRatio, parseHexColor, relativeLuminance } from "../src/validator.js";
import { preflightMemberPaths, validateMemberPath } from "../src/writer.js";

const GOLDEN = "./golden/sail-golden-vectors.json";

/** Keys that separate the comparators and the object-rebuilding sorters. */
const KEYS = ["b", "B", "a", "_", "10", "2", "-1", "01", "é", "！", "\u{1f600}", "Z", ""];

/** JSON-parsed so that `__proto__` is an own data property. */
const OBJECT_INPUTS: Record<string, string> = {
  mixedKeys: JSON.stringify(Object.fromEntries(KEYS.map((k, i) => [k, i]))),
  nested: '{"z":[{"b":1,"a":[2,{"d":null,"c":true}]}],"a":{}}',
  emptyObject: "{}",
  emptyArray: "[]",
  protoKey: '{"b":1,"__proto__":{"x":1},"a":2}',
  unicodeValues: '{"text":"é\\u00e9\\ud83d\\ude00\\u2028","n":-0.0,"f":1.5e-7}',
};

function attempt<T>(fn: () => T): { ok: T | "returned-undefined" } | { error: string } {
  try {
    const result = fn();
    return { ok: result === undefined ? "returned-undefined" : result };
  } catch (error) {
    const e = error as { code?: unknown; name?: unknown; message?: unknown };
    return { error: `${String(e.name)}:${String(e.code ?? "")}:${String(e.message)}` };
  }
}

function encodings() {
  const out: Record<string, unknown> = {};
  for (const [name, text] of Object.entries(OBJECT_INPUTS)) {
    const value = () => JSON.parse(text) as unknown;
    const json = attempt(() => canonicalizeJson(value()));
    out[name] = {
      canonicalizeJson: json,
      canonicalizeJsonSha256: "ok" in json ? computeSha256(json.ok) : null,
      canonicalizeProfile: attempt(() => canonicalizeProfile(value())),
      sortKeysUnsignedUtf8: attempt(() => JSON.stringify(sortKeysUnsignedUtf8(value()))),
      canonicalizeProfileV2: attempt(() => canonicalizeProfileV2(value())),
      canonicalDigestV2: attempt(() => computeCanonicalDigestV2(canonicalizeProfileV2(value()))),
    };
  }
  return out;
}

function keyOrders() {
  return {
    localeEn: [...KEYS].sort((a, b) => a.localeCompare(b, "en")),
    utf8Bytes: [...KEYS].sort(compareUtf8Keys),
    utf16Default: [...KEYS].sort(),
  };
}

const HEX_INPUTS = [
  "#000000", "#ffffff", "#FFFFFF", "000000", "#abc", "abc", " #abc ", "#1g2h3i",
  "#12345", "#1234567", "#abcd", "#aabbccdd", "", "#", "red", "#0a0a0a", "#0b0b0b",
];

const CONTRAST_PAIRS: Array<[string, string]> = [
  ["#000000", "#ffffff"], ["#ffffff", "#000000"], ["#777777", "#ffffff"],
  ["#0a0a0a", "#0b0b0b"], ["#abc", "#000"], ["#aabbccdd", "#000000"],
  ["#00000080", "#ffffff"], ["red", "#ffffff"], ["#1g2h3i", "#000000"],
];

function color() {
  const luminance: Record<string, number> = {};
  for (let c = 0; c < 256; c += 1) luminance[String(c)] = relativeLuminance([c, c, c]);
  return {
    parseHexColor: Object.fromEntries(HEX_INPUTS.map((h) => [h, parseHexColor(h)])),
    grayLuminance: luminance,
    contrast: CONTRAST_PAIRS.map(([a, b]) => ({ a, b, ratio: calculateContrastRatio(a, b) })),
  };
}

const MEMBER_PATHS = [
  "index.css", "styles/theme.css", "a/b/c.txt", ".hidden", "dir/.hidden", "with space.txt",
  "trailing.", "trailing ", "CON", "con.txt", "nul", "lpt1.css", "com9", "aux/x",
  "", "/abs", "../up", "a/../b", "a//b", "./a", "a\\b", "c:x", "tab\there", "\u007f",
  "é.css", ".tfss-write-lock", "dir/.tfss-write-lock", "\u{1f600}.css",
];

function paths() {
  return {
    validateMemberPath: Object.fromEntries(
      MEMBER_PATHS.map((p) => [p, attempt(() => validateMemberPath(p))]),
    ),
    preflight: {
      caseCollision: attempt(() => preflightMemberPaths(new Map([["A.css", "a"], ["a.css", "b"]]))),
      nfcCollision: attempt(() => preflightMemberPaths(new Map([["é.css", "a"], ["é.css", "b"]]))),
      fileUnderFile: attempt(() => preflightMemberPaths(new Map([["a", "x"], ["a/b", "y"]]))),
      empty: attempt(() => preflightMemberPaths(new Map())),
      ok: attempt(() => preflightMemberPaths(new Map([["a.css", "x"], ["b/c.css", "y"]]))),
    },
  };
}

describe("Odysseus extraction golden vectors (Solar Sail)", () => {
  it("records today's encodings, color math and path checks exactly", async () => {
    const vectors = {
      schema: "tfss.odysseus-golden-vectors-v1",
      encodings: encodings(),
      keyOrders: keyOrders(),
      color: color(),
      paths: paths(),
    };
    await expect(`${JSON.stringify(vectors, null, 2)}\n`).toMatchFileSnapshot(GOLDEN);
  });
});
