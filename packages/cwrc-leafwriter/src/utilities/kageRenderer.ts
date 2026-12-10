import { Kage, Polygons } from '@kurgm/kage-engine';
import kageCore from '../resources/glyphwiki/kageCore.json';

/**
 * Thin adapter around `@kurgm/kage-engine`, isolated behind this module so
 * the rest of CHHIV's glyph composer doesn't depend on that library's
 * internals directly (per plugins/glyph_maker.md §16 - "do not let the rest
 * of CHHIV depend on the implementation details of one third-party
 * library").
 *
 * `kageCore.json` is the bundled, dependency-closed subset of GlyphWiki's
 * dump (see scripts/extract-glyphwiki-kage-core.mjs) - it supplies KAGE
 * stroke geometry for ordinary Unicode characters used as composer
 * components. A composed glyph may also reference another project-local
 * glyph's own KAGE data as a component (recursive composition), which is why
 * `extraComponents` exists below: the bundle alone doesn't know about
 * glyphs a scholar composed locally.
 */

const KAGE_CORE: Record<string, string> = kageCore as unknown as Record<string, string>;

export const isKnownComponent = (name: string, extraComponents?: Record<string, string>): boolean =>
  name in KAGE_CORE || Boolean(extraComponents && name in extraComponents);

/**
 * Strips a "99:" record's "@N" render-parameter suffix from its component
 * reference (e.g. "u7259@4" -> "u7259"). Corrects a wrong assumption from
 * the Phase 1 extraction decision gate: that gate only needed to strip "@N"
 * to decide *which entries to bundle* (a Node script parsing the dump
 * directly) - it never established that `@kurgm/kage-engine`'s own
 * `makeGlyph` does the same stripping internally when it resolves a "99:"
 * reference against `kBuhin`. Empirically it does not: `kBuhin` is a plain
 * name->data map, and a reference to "u7259@4" looks up exactly that string,
 * not "u7259" - so a real GlyphWiki entry adopted via glyphwikiIndex.ts
 * (which commonly carries these suffixes; our own composeKageData never
 * generates them) silently rendered as an empty glyph, only visible as a
 * blank thumbnail, not as an entry in `unresolvedComponents` (which *did*
 * correctly strip "@N" for its own existence check, masking the mismatch).
 * Dropping "@N" rather than registering every variant is an acceptable
 * simplification given the composer's already-agreed "no stroke-level
 * deformation" scope - it renders the component's default form.
 */
const stripComponentRefSuffixes = (kageData: string): string =>
  kageData
    .split('$')
    .map((record) => {
      const fields = record.split(':');
      if (fields[0] !== '99' || fields.length < 8) return record;
      const atIndex = fields[7].indexOf('@');
      if (atIndex !== -1) fields[7] = fields[7].slice(0, atIndex);
      return fields.join(':');
    })
    .join('$');

/** Core components with their "@N" suffixes stripped, filled on first use. */
const strippedCore = new Map<string, string>();

const coreComponent = (name: string): string | undefined => {
  let data = strippedCore.get(name);
  if (data === undefined) {
    if (!Object.prototype.hasOwnProperty.call(KAGE_CORE, name)) return undefined;
    data = stripComponentRefSuffixes(KAGE_CORE[name]);
    strippedCore.set(name, data);
  }
  return data;
};

/**
 * An engine holding only `extraComponents`; core components are looked up
 * when the engine asks for them. Copying all ~229k core entries into a new
 * engine on every render cost ~380 ms per glyph, which froze the Compose
 * dialog while its project-glyph thumbnails drew.
 */
const buildEngine = (extraComponents?: Record<string, string>): Kage => {
  const kage = new Kage();
  if (extraComponents) {
    for (const [name, data] of Object.entries(extraComponents)) {
      kage.kBuhin.push(name, stripComponentRefSuffixes(data));
    }
  }
  kage.kBuhin.onMissing = coreComponent;
  return kage;
};

export interface RenderResult {
  svg: string;
  /** Component names referenced by `kageData` that resolved to nothing -
   * kage-engine renders the rest of the glyph anyway rather than throwing
   * (confirmed during the extraction decision gate), so a clean SVG string
   * alone is not proof every component was found; check this list too. */
  unresolvedComponents: string[];
}

const findDirectlyUnresolved = (
  kageData: string,
  extraComponents: Record<string, string> | undefined,
): string[] => {
  const unresolved: string[] = [];
  for (const record of kageData.split('$')) {
    const fields = record.split(':');
    if (fields[0] !== '99' || fields.length < 8) continue;
    const ref = fields[7];
    if (!ref) continue;
    const atIndex = ref.indexOf('@');
    const baseName = atIndex === -1 ? ref : ref.slice(0, atIndex);
    if (baseName && !isKnownComponent(baseName, extraComponents)) unresolved.push(baseName);
  }
  return unresolved;
};

/**
 * Unresolved refs in `kageData` itself, plus - critically - in every entry
 * of `extraComponents`. A flat one-level check was correct while every
 * `extraComponents` value was a previously-*saved* project glyph (already
 * validated when it was composed, so its own refs were guaranteed good by
 * construction). Phase D's tree preview breaks that assumption: a `nested`
 * slot's synthetic component is *not yet* validated - it's a live in-memory
 * preview - so a broken leaf several levels down produced an empty
 * `unresolvedComponents` at the top level (this function only looked at the
 * root's own two refs, never at what *those* refs' own data pointed to).
 * `extraComponents` from `previewComposerTree` is already a flat map of
 * every node in the tree, so one extra pass over its values - no recursion
 * needed - covers arbitrary nesting depth in one go.
 */
const findUnresolved = (
  kageData: string,
  extraComponents: Record<string, string> | undefined,
): string[] => {
  const unresolved = new Set(findDirectlyUnresolved(kageData, extraComponents));
  for (const componentData of Object.values(extraComponents ?? {})) {
    for (const name of findDirectlyUnresolved(componentData, extraComponents)) {
      unresolved.add(name);
    }
  }
  return [...unresolved];
};

/**
 * Renders one glyph's own KAGE data (e.g. what `composeKageData` produced,
 * or an existing project glyph's stored `kage` field) to an SVG string.
 * `extraComponents` supplies any project-local component glyphs referenced
 * by name that aren't in the bundled core.
 */
export const renderKageToSvg = (
  kageData: string,
  extraComponents?: Record<string, string>,
): RenderResult => {
  const kage = buildEngine(extraComponents);
  const name = '__preview__';
  kage.kBuhin.push(name, stripComponentRefSuffixes(kageData));
  const polygons = new Polygons();
  kage.makeGlyph(polygons, name);
  return {
    svg: polygons.generateSVG(),
    unresolvedComponents: findUnresolved(kageData, extraComponents),
  };
};
