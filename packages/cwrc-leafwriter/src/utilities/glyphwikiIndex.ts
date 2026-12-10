/**
 * Phase 2 "find before compose" lookup (see plugins/glyph_maker.md §7-9,
 * Phase 2): does GlyphWiki already have a glyph combining two given
 * components? Deliberately scoped narrower than a general GlyphWiki search:
 *
 * - Direct-containment only, not gwsearch's full nested-component DAG - it
 *   answers "does some glyph use exactly A and B as its two direct parts",
 *   which is exactly what a two-component composer ever needs to ask.
 * - Restricted, when the bundle was built, to compounds whose both direct
 *   components are already in kageCore.json (the composer's own component
 *   vocabulary) - see scripts/build-glyphwiki-compound-index.mjs. That
 *   guarantees every candidate this module can ever return is renderable
 *   with data already bundled, with no extra network/geometry fetch.
 *
 * Bundled as JSON (like kageCore.json), same rationale: this is a
 * filtered slice of GlyphWiki's dump, not the full ~295 MB thing - see the
 * decision-gate numbers this module's own build script reports. Unlike
 * kageCore it is loaded on demand: see preloadGlyphwikiIndex.
 */

export interface GlyphwikiCandidate {
  /** The GlyphWiki entry name this candidate is registered under, e.g. "abyterus_g0000". */
  name: string;
  /** This candidate's own KAGE data (its two "99:" component records). */
  kageData: string;
  componentA: string;
  componentB: string;
}

/** [name, kageData, componentA, componentB] tuples - compact form to avoid
 * repeating four JSON key names across 280k+ entries (see
 * scripts/build-glyphwiki-compound-index.mjs). */
type RawEntry = [string, string, string, string];

const pairKey = (a: string, b: string): string => [a, b].sort().join('\u0000');

let byPair: Map<string, GlyphwikiCandidate[]> | null = null;
let loading: Promise<void> | null = null;

const buildIndex = (rawEntries: RawEntry[]): Map<string, GlyphwikiCandidate[]> => {
  const map = new Map<string, GlyphwikiCandidate[]>();
  for (const [name, kageData, componentA, componentB] of rawEntries) {
    const entry: GlyphwikiCandidate = { name, kageData, componentA, componentB };
    const key = pairKey(componentA, componentB);
    const existing = map.get(key);
    if (existing) existing.push(entry);
    else map.set(key, [entry]);
  }
  return map;
};

/**
 * Loads the ~30 MB compound index in its own chunk. It used to be a static
 * import, so the Compose dialog could not appear until it had been fetched
 * and parsed; the dialog now calls this when it opens and re-runs its preview
 * once it resolves.
 */
export const preloadGlyphwikiIndex = (): Promise<void> => {
  if (byPair) return Promise.resolve();
  loading ??= import('../resources/glyphwiki/glyphwikiCompoundIndex.json').then((mod) => {
    // Webpack JSON modules expose `.default`; Jest's mock is the value itself.
    const raw = (mod as { default?: unknown }).default ?? mod;
    byPair = buildIndex(raw as RawEntry[]);
  });
  return loading;
};

export const isGlyphwikiIndexLoaded = (): boolean => byPair !== null;

/** Every bundled GlyphWiki entry that combines `componentA` and `componentB`
 * as its two direct components, in either order - independent of which IDS
 * operator/layout the composer's own preview currently has selected, since
 * GlyphWiki's actual geometry for the same pair may use a different shape
 * than the composer's default box formula. Empty until
 * preloadGlyphwikiIndex has resolved. */
export const findGlyphwikiCandidates = (
  componentA: string,
  componentB: string,
): GlyphwikiCandidate[] => byPair?.get(pairKey(componentA, componentB)) ?? [];
