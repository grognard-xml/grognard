/**
 * One spelling per authority id, so the same id written two ways (a bare
 * `Q13544596` and `http://www.wikidata.org/entity/Q13544596`) is stored once.
 * Every write to `entity_authorities` goes through these; migration 15 applies
 * the same rules to rows written before they did.
 */

/** Bare Wikidata Q-id or VIAF number when the value carries one; otherwise the trimmed value. */
export function normalizeAuthorityValue(type: string, value: string): string {
  const trimmed = value.trim();
  if (/^wikidata$/i.test(type.trim())) {
    const match = trimmed.match(/(Q\d+)\s*\/?\s*$/i);
    if (match) return match[1]!.toUpperCase();
  }
  if (/^viaf$/i.test(type.trim())) {
    const match = trimmed.match(/(\d+)\s*\/?\s*$/);
    if (match) return match[1]!;
  }
  return trimmed;
}

/** Store authority types with the conventional casing used in TEI idnos. */
export function canonicalizeAuthorityType(type: string): string {
  const trimmed = type.trim();
  const known: Record<string, string> = {
    wikidata: 'Wikidata',
    viaf: 'VIAF',
    cbdb: 'CBDB',
    dila: 'DILA',
    geonames: 'Geonames',
    getty: 'Getty',
    gnd: 'GND',
    norbert: 'NORBERT',
    ndl: 'NDL',
  };
  return known[trimmed.toLowerCase()] ?? trimmed;
}

/** Equal for two rows that name the same id, whatever the type's casing or the value's form. */
export function authorityDedupeKey(type: string, value: string): string {
  return `${type.trim().toLowerCase()}\u0000${normalizeAuthorityValue(type, value)}`;
}
