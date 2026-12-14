import { canonicalNationalityLabel } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/dynastyCrosswalk';
import type {
  EntityAssertionSummary,
  EntitySummary,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';

/**
 * Values an authority import wrote, one datum at a time, for the reading
 * card's review section. The sidebar's database panel offers the same
 * accept / reject / restore on each value; both call the same store methods.
 */

export type ReviewField =
  | 'name'
  | 'birth'
  | 'death'
  | 'dates'
  | 'description'
  | 'dynasty'
  | 'origin'
  | 'office'
  | 'title'
  | 'author'
  | 'coordinates'
  | 'level'
  | 'authority';

/**
 * Which store method accepts the value. Dates, coordinates, descriptions, and
 * administrative levels replace the shown value when accepted; the rest only
 * become the user's.
 */
export type ReviewAcceptMode = 'assertion' | 'date' | 'geo' | 'description' | 'adminLevel';

export interface ReviewRow {
  /** Stable React key: field, value, and status. */
  id: string;
  field: ReviewField;
  value: string;
  /** For an authority id, its type (`cbdb`, `wikidata`); null otherwise. */
  authorityType: string | null;
  precision: string | null;
  /** Authority names without their ids (`cbdb`, not `cbdb:1234`). */
  sources: string[];
  /** Every stored row with this value; accept and reject act on all of them. */
  keys: string[];
  acceptMode: ReviewAcceptMode;
}

export interface ReviewGroups {
  pending: ReviewRow[];
  rejected: ReviewRow[];
}

const FIELDS_BY_KIND: Record<EntitySummary['kind'], ReadonlySet<ReviewField>> = {
  person: new Set([
    'name',
    'birth',
    'death',
    'description',
    'dynasty',
    'origin',
    'office',
    'title',
    'authority',
  ]),
  work: new Set(['name', 'dates', 'description', 'author', 'authority']),
  office: new Set(['name', 'dates', 'description', 'authority']),
  place: new Set(['name', 'description', 'coordinates', 'level', 'authority']),
  org: new Set(['name', 'description', 'authority']),
  thing: new Set(['name', 'description', 'authority']),
};

const tableOf = (key: string): string => key.split(':')[0] ?? '';

/** The field an assertion belongs to, or null for one the card does not review. */
export function reviewFieldOf(assertion: EntityAssertionSummary): ReviewField | null {
  const table = tableOf(assertion.key);
  if (table === 'entity_names' || table === 'entity_translations') return 'name';
  if (assertion.element === 'birth') return 'birth';
  if (assertion.element === 'death') return 'death';
  if (assertion.element === 'idno') return 'authority';
  if (assertion.element === 'geo') return 'coordinates';
  if (assertion.element === 'nationality') return 'dynasty';
  if (assertion.element === 'affiliation') return 'office';
  if (assertion.element === 'nobleTitle') return 'title';
  if (assertion.element === 'author') return 'author';
  if (table === 'person_origins') return 'origin';
  if (assertion.element === 'note') {
    if (assertion.noteType === 'dates') return 'dates';
    if (assertion.noteType === 'description') return 'description';
    if (assertion.noteType === 'adminLevel') return 'level';
  }
  return null;
}

const ACCEPT_MODE: Partial<Record<ReviewField, ReviewAcceptMode>> = {
  birth: 'date',
  death: 'date',
  dates: 'date',
  coordinates: 'geo',
  description: 'description',
  level: 'adminLevel',
};

/** Add an authority name once, however it is capitalised (`Norbert`, `NORBERT`). */
function addSource(sources: string[], source: string | null | undefined): void {
  if (!source) return;
  const name = source.toLowerCase();
  if (!sources.some((existing) => existing.toLowerCase() === name)) sources.push(source);
}

/** A value as the card shows it: a nationality goes by its preferred label. */
function shownValue(field: ReviewField, assertion: EntityAssertionSummary): string {
  return field === 'dynasty'
    ? canonicalNationalityLabel(assertion.source, assertion.ref, assertion.value)
    : assertion.value.trim();
}

/** What makes two stored rows the same datum. */
function datumKey(field: ReviewField, assertion: EntityAssertionSummary): string {
  const authorityType = field === 'authority' ? (assertion.ref?.trim() ?? '') : '';
  const precision = assertion.precision?.trim() ?? '';
  return [field, authorityType, precision, shownValue(field, assertion)].join('\0');
}

/**
 * Active and rejected values from an authority, grouped by field and value.
 * A value the user accepted is `origin = 'user'` and leaves the list; XML
 * values come from the user's own documents and are not listed, nor is an
 * authority's copy of a value already accepted. Fields that do not belong to the entity's kind (a birth date on a place) are left out.
 */
export function reviewRows(entity: EntitySummary): ReviewGroups {
  const allowed = FIELDS_BY_KIND[entity.kind] ?? FIELDS_BY_KIND.thing;
  const groups = new Map<string, ReviewRow & { status: string }>();
  const accepted = new Set<string>();
  for (const assertion of entity.assertions) {
    if (assertion.origin !== 'user' || assertion.status !== 'active') continue;
    const field = reviewFieldOf(assertion);
    if (field) accepted.add(datumKey(field, assertion));
  }
  for (const assertion of entity.assertions) {
    if (assertion.origin !== 'authority') continue;
    if (assertion.status !== 'active' && assertion.status !== 'rejected') continue;
    const field = reviewFieldOf(assertion);
    if (!field || !allowed.has(field)) continue;
    const value = shownValue(field, assertion);
    if (!value) continue;
    const datum = datumKey(field, assertion);
    if (assertion.status === 'active' && accepted.has(datum)) continue;
    const authorityType = field === 'authority' ? (assertion.ref?.trim() ?? null) : null;
    const precision = assertion.precision?.trim() || null;
    const id = `${assertion.status}\0${datum}`;
    const source = assertion.source?.split(':')[0]?.trim() || authorityType;
    const group = groups.get(id);
    if (group) {
      group.keys.push(assertion.key);
      addSource(group.sources, source);
      continue;
    }
    groups.set(id, {
      id,
      field,
      value,
      authorityType,
      precision,
      sources: source ? [source] : [],
      keys: [assertion.key],
      acceptMode: ACCEPT_MODE[field] ?? 'assertion',
      status: assertion.status,
    });
  }
  const pending: ReviewRow[] = [];
  const rejected: ReviewRow[] = [];
  for (const { status, ...row } of groups.values()) {
    (status === 'active' ? pending : rejected).push(row);
  }
  return { pending, rejected };
}

/** The year at the start of a stored date (`-0551`, `0276-05-01`), or null for free text. */
export function reviewYear(value: string): number | null {
  const match = /^(-?\d{1,6})(?:-\d{2}){0,2}$/.exec(value.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1]!, 10);
  return Number.isFinite(year) ? year : null;
}

/** The authorities that wrote one name, accepted or not. */
function nameSources(entity: EntitySummary, text: string): string[] {
  const sources: string[] = [];
  for (const assertion of entity.assertions) {
    if (assertion.status !== 'active' || assertion.value.trim() !== text) continue;
    if (reviewFieldOf(assertion) === 'name') {
      addSource(sources, assertion.source?.split(':')[0]?.trim());
    }
  }
  return sources;
}

/**
 * A family name is usually split off a full name, so the import stores no
 * authority on it. It came from an authority that gave both a given name and
 * the full name made of the two.
 */
function familyNameSources(entity: EntitySummary, value: string): string[] {
  const named = (type: 'family' | 'given') =>
    entity.nameEntries.filter((entry) => entry.type === type).map((entry) => entry.text.trim());
  const imported = entity.assertions.some(
    (assertion) => assertion.origin === 'authority' && assertion.value.trim() === value,
  );
  if (!imported || !named('family').includes(value)) return [];
  const sources: string[] = [];
  for (const given of named('given')) {
    const full = [`${value}${given}`, `${value} ${given}`, `${given} ${value}`].flatMap((name) =>
      nameSources(entity, name),
    );
    for (const source of nameSources(entity, given)) {
      if (full.includes(source)) addSource(sources, source);
    }
  }
  return sources;
}

/**
 * For one value shown in the edit form: the authorities it came from, accepted
 * or not, and what is still waiting for accept or reject.
 */
export function valueProvenance(
  entity: EntitySummary,
  field: ReviewField,
  value: string,
  pending: ReviewRow[],
): { sources: string[]; pending: ReviewRow[] } {
  const target = value.trim();
  if (!target) return { sources: [], pending: [] };
  const matching = pending.filter((row) => row.field === field && row.value === target);
  const sources: string[] = [];
  for (const source of matching.flatMap((row) => row.sources)) addSource(sources, source);
  for (const assertion of entity.assertions) {
    if (assertion.status !== 'active' || reviewFieldOf(assertion) !== field) continue;
    if (shownValue(field, assertion) !== target) continue;
    addSource(sources, assertion.source?.split(':')[0]?.trim());
  }
  if (field === 'name' && sources.length === 0) {
    sources.push(...familyNameSources(entity, target));
  }
  return { sources, pending: matching };
}

/**
 * The authorities a value shown on the record card came from, whether or not it
 * has been accepted. The card shows a nationality under its preferred label, so
 * the stored label is compared in that form.
 */
export function valueSources(entity: EntitySummary, field: ReviewField, value: string): string[] {
  const sources: string[] = [];
  const target = value.trim();
  for (const assertion of entity.assertions) {
    if (assertion.status !== 'active' || reviewFieldOf(assertion) !== field) continue;
    if (shownValue(field, assertion) === target)
      addSource(sources, assertion.source?.split(':')[0]?.trim());
  }
  return sources;
}
