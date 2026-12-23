import idsUnicodeIndexData from '../resources/ids/idsUnicodeIndex.json';
import { formsOf } from './radicalForms';

/**
 * Phase A of the composer visual redesign (see
 * plugins/composer-visual-redesign.md §3): "does this exact IDS composition
 * already correspond to a real, assigned Unicode character?" - the check
 * zi.tools performs first, before anything else, and which CHHIV was
 * missing (its own Route A check only caught the narrower case of a
 * specific GlyphWiki entry named after a bare codepoint).
 *
 * Bundled from the CHISE IDS project's `ids.txt` (via
 * github.com/cjkvi/cjkvi-ids, GPL-2.0-or-later - see THIRD_PARTY_NOTICES.md)
 * as an exact-match `[idsString, character]` lookup table - see
 * scripts/build-ids-unicode-index.mjs. This is a different shape of lookup
 * from glyphwikiIndex.ts's unordered component-pair search: an IDS string is
 * a fully specified structure (operator + ordered components), so the match
 * is exact-or-nothing, not "which entries contain both of these."
 */

type RawEntry = [ids: string, char: string];

const RAW_ENTRIES = idsUnicodeIndexData as unknown as RawEntry[];

let byIds: Map<string, string> | null = null;

const index = (): Map<string, string> => {
  if (byIds) return byIds;
  byIds = new Map(RAW_ENTRIES);
  return byIds;
};

/** The IDS with every radical written as its family's base form, so 業刀 and
 * 業刂 (the same character, the radical drawn differently) compare equal. */
const withBaseRadicals = (ids: string): string =>
  Array.from(ids)
    .map((char) => formsOf(char)[0] ?? char)
    .join('');

/** Each character's first-listed decomposition only. The data lists a character's primary
 * form first; what follows are other spellings, some with a look-alike component
 * (豬 as ⿰豸者 as well as ⿰豕者). */
let primary: RawEntry[] | null = null;

const primaryEntries = (): RawEntry[] => {
  if (primary) return primary;
  const seen = new Set<string>();
  primary = RAW_ENTRIES.filter(([, char]) => !seen.has(char) && Boolean(seen.add(char)));
  return primary;
};

let primaryByIds: Map<string, string> | null = null;

/** Base-radical IDS -> character; `null` when two different characters share it,
 * because then the radical forms alone cannot tell them apart. */
const baseRadicalMap = (entries: RawEntry[]): Map<string, string | null> => {
  const map = new Map<string, string | null>();
  for (const [ids, char] of entries) {
    const key = withBaseRadicals(ids);
    const known = map.get(key);
    if (known === undefined) map.set(key, char);
    else if (known !== char) map.set(key, null);
  }
  return map;
};

let byBaseRadicals: Map<string, string | null> | null = null;
let primaryByBaseRadicals: Map<string, string | null> | null = null;

/** The already-assigned Unicode character for this IDS string (e.g.
 * "⿰言某" -> "謀"), or `null` if this structure has no standard
 * decomposition on record - most compositions won't match, but per
 * composer-visual-redesign.md's own empirical check, a real fraction do.
 * An exact match wins; failing that, the radicals are compared by family, so
 * "⿰業刀" finds 𠟪, which the data records as "⿰業刂".
 * With `normalise` (the default) a character's alternative spellings find it
 * too; without it only its first-listed decomposition does. */
export const findEncodedCharacterForIds = (
  ids: string,
  { normalise = true }: { normalise?: boolean } = {},
): string | null => {
  if (normalise) {
    byBaseRadicals ??= baseRadicalMap(RAW_ENTRIES);
    return index().get(ids) ?? byBaseRadicals.get(withBaseRadicals(ids)) ?? null;
  }
  primaryByIds ??= new Map(primaryEntries());
  primaryByBaseRadicals ??= baseRadicalMap(primaryEntries());
  return primaryByIds.get(ids) ?? primaryByBaseRadicals.get(withBaseRadicals(ids)) ?? null;
};

let byChar: Map<string, string[]> | null = null;

const reverseIndex = (): Map<string, string[]> => {
  if (byChar) return byChar;
  byChar = new Map();
  for (const [rawIds, char] of RAW_ENTRIES) {
    // The bundled data has one entry with a leftover regional tag (`[O]"`).
    const ids = rawIds.replace(/\[[A-Z,]*\]"?$/, '');
    // A character that decomposes to itself (a stroke, a radical) is atomic.
    if (ids === char) continue;
    const list = byChar.get(char);
    if (!list) byChar.set(char, [ids]);
    else if (!list.includes(ids)) list.push(ids);
  }
  return byChar;
};

/** Every IDS the data records for this character (e.g. "謀" -> ["⿰言某"]), in
 * the data's own order, or `[]` when it cannot be broken apart: an atomic
 * component, a character the data has no entry for, or anything that is not a
 * single character. Only the first code point is considered. */
export const findIdsDecompositions = (input: string): string[] => {
  const char = Array.from(input.trim())[0];
  if (!char) return [];
  return reverseIndex().get(char) ?? [];
};
