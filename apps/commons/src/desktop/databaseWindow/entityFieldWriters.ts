import { canonicalNationalityLabel } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/dynastyCrosswalk';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import {
  ALL_NAME_TYPES,
  type NameTypeId,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/nameTypes';

/**
 * The store methods one field edit needs. `EntityStore` already has them;
 * tests can pass a fake with only the methods a case calls.
 */
import type { PlaceChoice } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/originPlaceMatch';
import type { RecordKind } from './RecordPicker';

export interface EntityFieldStore {
  sqliteRenamePrimaryName(entityId: string, text: string): Promise<boolean>;
  sqliteSetRomanizedName(entityId: string, text: string, language?: string): Promise<void>;
  sqliteUpdateDescription(entityId: string, description: string | null): Promise<void>;
  sqliteRenameNameByText(input: {
    entityId: string;
    fromText: string;
    toText: string;
    nameType: string | null;
  }): Promise<boolean>;
  sqliteRemoveTypedName(input: {
    entityId: string;
    text: string;
    nameType: string | null;
  }): Promise<boolean>;
  sqliteAddName(input: {
    entityId: string;
    text: string;
    nameType?: string | null;
    nameRole?: string;
    language?: string | null;
    origin?: 'user' | 'authority' | 'xml';
  }): Promise<unknown>;
  sqliteUpdateNames(input: {
    entityId: string;
    text: string;
    nameType?: string | null;
    fromNameType?: string | null;
    language?: string | null;
  }): Promise<number>;
  sqliteSetUserDate(input: {
    entityId: string;
    part: 'birth' | 'death';
    year: number | null;
    precision?: string | null;
  }): Promise<void>;
  sqliteSetUserWorkDate(input: {
    entityId: string;
    startYear: number | null;
    endYear?: number | null;
    startPrecision?: string | null;
    endPrecision?: string | null;
  }): Promise<void>;
  sqliteSetWorkType(input: { entityId: string; workType: string | null }): Promise<void>;
  sqliteUpdateSubtype(entityId: string, subtype: string | null): Promise<void>;
  sqliteAddPersonLabel(input: {
    entityId: string;
    kind: RepeatableKind;
    text: string;
  }): Promise<{ status: 'added'; key: string } | { status: 'duplicate' } | { status: 'invalid' }>;
  sqliteCreatePopulated(input: {
    id: string;
    kind: RecordKind;
    names: { text: string; language: string | null; isPrimary: boolean; origin: 'user' }[];
  }): Promise<unknown>;
  sqliteSetRecordLink(input: {
    entityId: string;
    keys: string[];
    recordId: string | null;
  }): Promise<boolean>;
  sqliteSearchPlaces?(input: {
    query: string;
    startYear?: number | null;
    endYear?: number | null;
  }): Promise<PlaceChoice[]>;
  sqlitePlaceForAuthority?(choice: PlaceChoice): Promise<string>;
  sqliteRenamePersonLabel(input: {
    entityId: string;
    key: string;
    text: string;
  }): Promise<'renamed' | 'duplicate' | 'unchanged' | 'missing'>;
  sqliteRemoveAssertion(entityId: string, key: string): Promise<boolean>;
  sqliteRestoreAssertion(entityId: string, key: string): Promise<boolean>;
}

/** Input the form cannot save. `code` names a message under `database_window`. */
export class FieldInputError extends Error {
  constructor(readonly code: 'invalid_year' | 'translation_needs_language' | 'already_listed') {
    super(code);
    this.name = 'FieldInputError';
  }
}

const trim = (value: string) => value.trim();

export async function writePrimaryName(
  store: EntityFieldStore,
  entityId: string,
  next: string,
  previous: string,
): Promise<boolean> {
  const text = trim(next);
  if (!text || text === trim(previous)) return false;
  return store.sqliteRenamePrimaryName(entityId, text);
}

export async function writeRomanized(
  store: EntityFieldStore,
  entityId: string,
  next: string,
  previous: string,
): Promise<boolean> {
  const text = trim(next);
  if (text === trim(previous)) return false;
  await store.sqliteSetRomanizedName(entityId, text);
  return true;
}

export async function writeDescription(
  store: EntityFieldStore,
  entityId: string,
  next: string,
  previous: string,
): Promise<boolean> {
  const text = trim(next);
  if (text === trim(previous)) return false;
  await store.sqliteUpdateDescription(entityId, text || null);
  return true;
}

export async function writeWorkType(
  store: EntityFieldStore,
  entityId: string,
  next: string,
  previous: string,
): Promise<boolean> {
  const workType = trim(next) || 'book';
  if (workType === (trim(previous) || 'book')) return false;
  await store.sqliteSetWorkType({ entityId, workType });
  return true;
}

export async function writeSubtype(
  store: EntityFieldStore,
  entityId: string,
  next: string,
  previous: string,
): Promise<boolean> {
  const subtype = trim(next);
  if (subtype === trim(previous)) return false;
  await store.sqliteUpdateSubtype(entityId, subtype || null);
  return true;
}

// ---------------------------------------------------------------------------
// Typed names
// ---------------------------------------------------------------------------

/** One name row in the edit form. */
export interface EditNameRow {
  type: NameTypeId | 'unclassified';
  text: string;
  lang: string | null;
}

const PERSON_NAME_TYPES = ALL_NAME_TYPES.filter(
  (type) => type !== 'primary' && type !== 'romanization',
);
const OTHER_NAME_TYPES: NameTypeId[] = ['translation', 'variant'];

const storedType = (type: EditNameRow['type']): string | null =>
  type === 'unclassified' ? null : type;

const allowedTypes = (kind: EntitySummary['kind']): NameTypeId[] =>
  kind === 'person' ? PERSON_NAME_TYPES : OTHER_NAME_TYPES;

/**
 * The types a name row can be given. The primary name and romanization have
 * their own fields. Other kinds than a person get translation and variant,
 * matching the sidebar.
 */
export function editNameTypes(kind: EntitySummary['kind']): EditNameRow['type'][] {
  return [...allowedTypes(kind), 'unclassified'];
}

/**
 * The names the edit form lists, one row each, grouped by type. A type can
 * have several. The blank row that adds a name is the form's own.
 */
export function editNameRows(entity: EntitySummary): EditNameRow[] {
  const allowed = allowedTypes(entity.kind);
  const rows: EditNameRow[] = [];
  for (const entry of entity.nameEntries) {
    const text = entry.text.trim();
    if (!text || entry.type === 'primary' || entry.type === 'romanization') continue;
    const type: EditNameRow['type'] = entry.type ?? 'unclassified';
    if (type !== 'unclassified' && !allowed.includes(type)) continue;
    rows.push({ type, text, lang: entry.lang });
  }
  if (entity.kind === 'person') {
    const family = entity.familyName?.trim();
    if (family && !rows.some((row) => row.type === 'family')) {
      rows.push({ type: 'family', text: family, lang: null });
    }
    const given = entity.givenName?.trim();
    if (given && !rows.some((row) => row.type === 'given')) {
      rows.push({ type: 'given', text: given, lang: null });
    }
  }
  return editNameTypes(entity.kind).flatMap((type) => rows.filter((row) => row.type === type));
}

/**
 * Add (empty `previous`), remove (empty `next`), or change one name: its
 * letters, its type, or a translation's language.
 */
export async function writeTypedName(
  store: EntityFieldStore,
  entityId: string,
  next: EditNameRow,
  previous: EditNameRow,
): Promise<boolean> {
  const nextText = trim(next.text);
  const previousText = trim(previous.text);
  const nextLang = next.lang?.trim() || null;
  const previousLang = previous.lang?.trim() || null;
  const retyped = next.type !== previous.type;
  if (nextText === previousText && nextLang === previousLang && !(retyped && nextText)) {
    return false;
  }
  if (next.type === 'translation' && nextText && !nextLang) {
    throw new FieldInputError('translation_needs_language');
  }

  const nameType = storedType(next.type);
  const previousType = storedType(previous.type);
  const add = () =>
    store.sqliteAddName({
      entityId,
      text: nextText,
      nameType,
      language: nextLang,
      nameRole: 'variant',
      origin: 'user',
    });
  // Only this type's row: the same text may also be the primary name or another type.
  const remove = () =>
    store.sqliteRemoveTypedName({ entityId, text: previousText, nameType: previousType });

  if (!previousText) {
    await add();
    return true;
  }
  if (!nextText) {
    await remove();
    return true;
  }
  // Translations are stored apart from names, so crossing over replaces the row.
  if (retyped && (next.type === 'translation' || previous.type === 'translation')) {
    await remove();
    await add();
    return true;
  }
  if (previousText !== nextText) {
    const renamed = await store.sqliteRenameNameByText({
      entityId,
      fromText: previousText,
      toText: nextText,
      nameType: previousType,
    });
    if (!renamed) {
      await add();
      return true;
    }
  }
  if (retyped) {
    const changed = await store.sqliteUpdateNames({
      entityId,
      text: nextText,
      nameType,
      fromNameType: previousType,
    });
    // A 姓 or 名 shown from the record's own fields has no name row yet.
    if (!changed) await add();
  } else if (nextLang !== previousLang) {
    await store.sqliteUpdateNames({
      entityId,
      text: nextText,
      nameType,
      language: nextLang,
    });
  }
  return true;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

export interface PersonDateDraft {
  birthYear: string;
  birthBce: boolean;
  birthPrecision: string;
  deathYear: string;
  deathBce: boolean;
  deathPrecision: string;
}

export interface WorkDateDraft {
  startYear: string;
  startBce: boolean;
  endYear: string;
  endBce: boolean;
  startPrecision: string;
  endPrecision: string;
}

const yearField = (year: number | null | undefined): { text: string; bce: boolean } => {
  if (year == null) return { text: '', bce: false };
  return { text: String(Math.abs(year)), bce: year < 0 };
};

const activePrecision = (
  entity: Pick<EntitySummary, 'assertions'>,
  element: 'birth' | 'death',
): string => {
  const matches = entity.assertions.filter(
    (assertion) => assertion.element === element && assertion.status === 'active',
  );
  const selected = matches.find((assertion) => assertion.origin === 'user') ?? matches[0];
  return selected?.precision?.trim() || '';
};

/** The date form for a person, including floruit stored on the work-date row. */
export function personDatesFromEntity(
  entity: Pick<EntitySummary, 'assertions' | 'startYear' | 'endYear' | 'workDate'>,
): PersonDateDraft {
  if (entity.workDate?.startPrecision === 'fl.') {
    const start = yearField(entity.workDate.startYear);
    const end = yearField(entity.workDate.endYear);
    return {
      birthYear: start.text,
      birthBce: start.bce,
      birthPrecision: 'fl.',
      deathYear: end.text,
      deathBce: end.bce,
      deathPrecision: '',
    };
  }
  const birth = yearField(entity.startYear);
  const death = yearField(entity.endYear);
  return {
    birthYear: birth.text,
    birthBce: birth.bce,
    birthPrecision: activePrecision(entity, 'birth'),
    deathYear: death.text,
    deathBce: death.bce,
    deathPrecision: activePrecision(entity, 'death'),
  };
}

export function workDatesFromEntity(
  entity: Pick<EntitySummary, 'startYear' | 'endYear' | 'workDate'>,
): WorkDateDraft {
  const work = entity.workDate;
  const start = yearField(work?.startYear ?? entity.startYear);
  const end = yearField(work?.endYear ?? entity.endYear);
  return {
    startYear: start.text,
    startBce: start.bce,
    endYear: end.text,
    endBce: end.bce,
    startPrecision: work?.startPrecision?.trim() || '',
    endPrecision: work?.endPrecision?.trim() || '',
  };
}

/**
 * Plain digits, plus what people type with Chinese and Japanese input methods:
 * full-width digits (NFKC turns them into ASCII), a trailing 年, and an era
 * marker that means BCE (前, 公元前, 西元前, 紀元前, a leading minus, or a
 * trailing BCE / BC). 公元, 西元 and 紀元 alone (CE) are accepted too.
 */
const YEAR_PATTERN =
  /^(?<bceMark>公元前|西元前|紀元前|前|-)?(?:公元|西元|紀元)?(?<digits>\d{1,5})年?(?:(?<bceSuffix>BCE|BC|B\.C\.E?\.?)|CE|AD|A\.D\.)?$/i;

/**
 * A year from the form. Empty means no year. Anything else that is not a
 * year throws, so a typo never clears a stored date.
 */
export const parseYearInput = (value: string, bce: boolean): number | null => {
  const text = value.normalize('NFKC').replace(/\s+/g, '');
  if (!text) return null;
  const match = YEAR_PATTERN.exec(text);
  if (!match?.groups) throw new FieldInputError('invalid_year');
  const number = Number(match.groups.digits);
  const marked = Boolean(match.groups.bceMark || match.groups.bceSuffix);
  return marked || bce ? -number : number;
};

const sameDraft = (left: object, right: object): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

export async function writePersonDates(
  store: EntityFieldStore,
  entityId: string,
  next: PersonDateDraft,
  previous: PersonDateDraft,
): Promise<boolean> {
  if (sameDraft(next, previous)) return false;
  // Parse both years before writing either, so a bad year writes nothing.
  const birth = parseYearInput(next.birthYear, next.birthBce);
  const death = parseYearInput(next.deathYear, next.deathBce);
  if (next.birthPrecision === 'fl.') {
    await store.sqliteSetUserDate({ entityId, part: 'birth', year: null, precision: null });
    await store.sqliteSetUserDate({ entityId, part: 'death', year: null, precision: null });
    await store.sqliteSetUserWorkDate({
      entityId,
      startYear: birth,
      endYear: death ?? birth,
      startPrecision: 'fl.',
      endPrecision: null,
    });
    return true;
  }
  if (previous.birthPrecision === 'fl.') {
    await store.sqliteSetUserWorkDate({ entityId, startYear: null, endYear: null });
  }
  await store.sqliteSetUserDate({
    entityId,
    part: 'birth',
    year: birth,
    precision: next.birthPrecision || null,
  });
  await store.sqliteSetUserDate({
    entityId,
    part: 'death',
    year: death,
    precision: next.deathPrecision || null,
  });
  return true;
}

export async function writeWorkDates(
  store: EntityFieldStore,
  entityId: string,
  next: WorkDateDraft,
  previous: WorkDateDraft,
): Promise<boolean> {
  if (sameDraft(next, previous)) return false;
  const startYear = parseYearInput(next.startYear, next.startBce);
  const endYear = parseYearInput(next.endYear, next.endBce);
  await store.sqliteSetUserWorkDate({
    entityId,
    startYear,
    endYear,
    startPrecision: next.startPrecision || null,
    endPrecision: next.endPrecision || null,
  });
  return true;
}

// ---------------------------------------------------------------------------
// Offices, dynasties, and places of origin
// ---------------------------------------------------------------------------

/** One list the person edit form edits a row at a time. */
export type RepeatableKind = 'office' | 'dynasty' | 'origin';

/**
 * One value, or the blank row that adds one. `key` is the first stored row and
 * `keys` every stored row with this text: two authorities, or one imported
 * twice, are still one line. A blank row has no key.
 */
export interface RepeatableRow {
  key: string | null;
  keys: string[];
  text: string;
  /** For a role, the office record it is linked to. */
  link?: string | null;
}

const REPEATABLE_ELEMENT: Record<RepeatableKind, string> = {
  office: 'affiliation',
  dynasty: 'nationality',
  origin: 'placeName',
};

/**
 * The active values of one list, one row each, then a blank row. Rejected
 * values stay out of the form.
 */
export function repeatableRows(entity: EntitySummary, kind: RepeatableKind): RepeatableRow[] {
  const element = REPEATABLE_ELEMENT[kind];
  const byText = new Map<string, RepeatableRow>();
  for (const assertion of entity.assertions) {
    if (assertion.element !== element || assertion.status !== 'active') continue;
    // 唐 and 唐朝 are one nationality, so one row.
    const text =
      kind === 'dynasty'
        ? canonicalNationalityLabel(assertion.source, assertion.ref, assertion.value)
        : assertion.value.trim();
    if (!text) continue;
    const row = byText.get(text);
    if (row) {
      row.keys.push(assertion.key);
      if (assertion.link) row.link ??= assertion.link;
    } else {
      byText.set(text, {
        key: assertion.key,
        keys: [assertion.key],
        text,
        ...(assertion.link ? { link: assertion.link } : {}),
      });
    }
  }
  return [...byText.values(), { key: null, keys: [], text: '' }];
}

/**
 * Add, rename, or clear one value, in every row that holds it. A rename keeps
 * the first row, with its origin and source, clears its links (which named the
 * old text), and removes the other copies. Clearing uses the assertion remove:
 * a user's row is deleted, an authority's row is rejected.
 *
 * Undo calls this with the rows swapped, so `next` may be a value that was
 * cleared, or one with more copies than `previous`: authority rows are
 * restored rather than added again as the user's. When a value is added, its
 * key is written into `next`, so undo and redo act on that row.
 */
export async function writeRepeatableRow(
  store: EntityFieldStore,
  entityId: string,
  kind: RepeatableKind,
  next: RepeatableRow,
  previous: RepeatableRow,
): Promise<boolean> {
  const nextText = trim(next.text);
  const previousText = trim(previous.text);
  if (nextText === previousText) return false;
  const restore = async (keys: string[]) => {
    let restored = false;
    for (const key of keys) {
      if (await store.sqliteRestoreAssertion(entityId, key)) restored = true;
    }
    return restored;
  };
  const remove = async (keys: string[]) => {
    let removed = false;
    for (const key of keys) {
      if (await store.sqliteRemoveAssertion(entityId, key)) removed = true;
    }
    return removed;
  };

  if (!previousText && nextText) {
    if (await restore(next.keys)) return true;
    const added = await store.sqliteAddPersonLabel({ entityId, kind, text: nextText });
    if (added.status === 'duplicate') throw new FieldInputError('already_listed');
    if (added.status !== 'added') return false;
    next.key = added.key;
    next.keys = [added.key];
    // A value chosen from a record is linked as it is added.
    if (next.link) {
      await store.sqliteSetRecordLink({ entityId, keys: next.keys, recordId: next.link });
    }
    return true;
  }
  if (!previous.key) return false;
  if (!nextText) return remove(previous.keys);
  const renamed = await store.sqliteRenamePersonLabel({
    entityId,
    key: previous.key,
    text: nextText,
  });
  if (renamed === 'duplicate') throw new FieldInputError('already_listed');
  if (renamed !== 'renamed') return false;
  // A rename clears the link; undoing one brings it back.
  if (next.link) {
    await store.sqliteSetRecordLink({ entityId, keys: [previous.key], recordId: next.link });
  }
  await remove(previous.keys.filter((key) => key !== previous.key && !next.keys.includes(key)));
  await restore(next.keys.filter((key) => !previous.keys.includes(key)));
  return true;
}

/** Link a role (every copy of it) to an office record, or unlink it with null. */
export async function writeRecordLink(
  store: EntityFieldStore,
  entityId: string,
  next: RepeatableRow,
  previous: RepeatableRow,
): Promise<boolean> {
  if ((next.link ?? null) === (previous.link ?? null) || previous.keys.length === 0) return false;
  return store.sqliteSetRecordLink({ entityId, keys: previous.keys, recordId: next.link ?? null });
}

// ---------------------------------------------------------------------------
// One-level undo
// ---------------------------------------------------------------------------

/** The last successful save. A second undo writes the edited value back. */
export interface FieldUndo {
  entityId: string;
  undone: boolean;
  writePrevious: () => Promise<void>;
  writeCurrent: () => Promise<void>;
}

export function fieldUndo(
  entityId: string,
  writePrevious: () => Promise<void>,
  writeCurrent: () => Promise<void>,
): FieldUndo {
  return { entityId, undone: false, writePrevious, writeCurrent };
}

/** Run the remembered direction and flip it, so the next press goes the other way. */
export async function applyFieldUndo(slot: FieldUndo): Promise<FieldUndo> {
  if (slot.undone) await slot.writeCurrent();
  else await slot.writePrevious();
  return { ...slot, undone: !slot.undone };
}
