import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import {
  ALL_NAME_TYPES,
  type NameTypeId,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/nameTypes';
import {
  dateFormatLanguageForCode,
  dateFormatSettingsForLang,
  type DateFormatSettings,
  type StoredDateFormatState,
} from '../../../../../packages/cwrc-leafwriter/src/layout/entityFields/dateFormatSettings';
import {
  formatYearValue,
  localizePrecision,
  parsePrecision,
  type PrecisionBase,
} from '../../../../../packages/cwrc-leafwriter/src/layout/entityFields/entityDisplay';
import { formatCjkYear } from '../../../../../packages/cwrc-leafwriter/src/layout/entityFields/mentionRender';

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/**
 * How the card writes dates: the project's date-format settings for one
 * language (Settings → translation policy), and whether that language uses
 * CJK typography (前552～前479年, 生於約276年).
 */
export interface ReadingDateFormat {
  settings: DateFormatSettings;
  cjk: boolean;
}

const CJK_DATE_LANGUAGES = new Set(['zh', 'ja', 'ko']);

/**
 * Date format for an interface language. Languages without their own bucket
 * (Tibetan among them, for now) use the English settings.
 */
export const readingDateFormatFor = (
  lang: string | null | undefined,
  state?: StoredDateFormatState,
): ReadingDateFormat => ({
  settings: dateFormatSettingsForLang(lang, state),
  cjk: CJK_DATE_LANGUAGES.has(dateFormatLanguageForCode(lang)),
});

interface DateParts {
  start: number | null;
  end: number | null;
  startPrecision: string | null;
  endPrecision: string | null;
}

/** The assertion whose year the summary already shows: the user's, else the first active one. */
const activePrecision = (entity: EntitySummary, element: 'birth' | 'death'): string | null => {
  const matches = entity.assertions.filter(
    (assertion) => assertion.element === element && assertion.status === 'active',
  );
  const selected = matches.find((assertion) => assertion.origin === 'user') ?? matches[0];
  const precision = selected?.precision?.trim();
  return precision || null;
};

const isFloruit = (entity: EntitySummary): boolean =>
  entity.workDate?.startPrecision === 'fl.' || entity.workDate?.endPrecision === 'fl.';

const lifeDates = (entity: EntitySummary): DateParts => {
  let startPrecision = activePrecision(entity, 'birth');
  let endPrecision = activePrecision(entity, 'death');
  if (!startPrecision && !endPrecision && entity.workDate) {
    startPrecision = entity.workDate.startPrecision?.trim() || null;
    endPrecision = entity.workDate.endPrecision?.trim() || null;
  }
  return { start: entity.startYear, end: entity.endYear, startPrecision, endPrecision };
};

type YearSpan = { year: number } | { start: number; end: number };

/** One year, or a span when the two years differ; null when there is no year. */
const spanOf = (start: number | null, end: number | null): YearSpan | null => {
  if (start == null && end == null) return null;
  if (start != null && end != null && start !== end) return { start, end };
  return { year: (start ?? end) as number };
};

const westernDateLine = (
  parts: DateParts,
  { settings }: ReadingDateFormat,
  person: boolean,
): string | null => {
  const span = spanOf(parts.start, parts.end);
  if (!span) return null;
  const year = (value: number) => formatYearValue(value, settings);
  const label = (raw: string | null, base: PrecisionBase) =>
    raw ? localizePrecision(raw, base, settings).trim() : '';
  const startLabel = label(parts.startPrecision, 'b');
  const endLabel = label(parts.endPrecision, 'd');

  if ('year' in span) {
    const onlyEnd = parts.start == null;
    const given = onlyEnd ? endLabel : startLabel || endLabel;
    // A lone year on a person needs b./d., or it reads as either.
    const word =
      given || (person ? localizePrecision(null, onlyEnd ? 'd' : 'b', settings).trim() : '');
    return word ? `${word} ${year(span.year)}` : year(span.year);
  }

  const range = `${year(span.start)}–${year(span.end)}`;
  // One qualifier covers the whole span (`b. ca. 276–324`); two different ones
  // label each end (`b. ca. 276–d. 324`).
  if (!startLabel && !endLabel) return range;
  if (startLabel && (!endLabel || startLabel === endLabel)) return `${startLabel} ${range}`;
  if (!startLabel) return `${year(span.start)}–${endLabel} ${year(span.end)}`;
  return `${startLabel} ${year(span.start)}–${endLabel} ${year(span.end)}`;
};

const cjkDateLine = (
  parts: DateParts,
  { settings }: ReadingDateFormat,
  person: boolean,
): string | null => {
  const span = spanOf(parts.start, parts.end);
  if (!span) return null;
  const year = (value: number) => formatCjkYear(value, settings);
  const suffix = settings.yearSuffix ?? '年';
  const separator = settings.rangeSeparator ?? '～';
  // CJK qualifiers attach without spaces: 生於約, 卒於.
  const word = (raw: string | null, base: PrecisionBase) =>
    localizePrecision(raw, base, settings).replace(/\s+/g, '');
  // Inside a span only circa and active/active-to are worth a mark; b./d. are implied.
  const spanMark = (raw: string | null) => {
    if (!raw) return '';
    const parsed = parsePrecision(raw);
    if (!parsed) return raw.replace(/\s+/g, '');
    if (parsed.base === 'b' || parsed.base === 'd') return parsed.circa ? settings.circaWord : '';
    return word(raw, parsed.base);
  };

  if ('year' in span) {
    const onlyEnd = parts.start == null;
    const raw = onlyEnd ? parts.endPrecision : (parts.startPrecision ?? parts.endPrecision);
    const prefix = raw || person ? word(raw, onlyEnd ? 'd' : 'b') : '';
    return `${prefix}${year(span.year)}${suffix}`;
  }
  return `${spanMark(parts.startPrecision)}${year(span.start)}${separator}${spanMark(
    parts.endPrecision,
  )}${year(span.end)}${suffix}`;
};

/**
 * Subtitle dates in the interface language's date format, keeping the stored
 * qualifier. Null when the record has no years. Floruit uses `workDate` years
 * when they are stored, otherwise the summary years.
 */
export const readingDateLine = (
  entity: EntitySummary,
  format: ReadingDateFormat,
): string | null => {
  if (isFloruit(entity)) {
    const start = entity.workDate?.startYear ?? entity.startYear;
    const end = entity.workDate?.endYear ?? entity.endYear;
    const span = spanOf(start, end);
    if (!span) return null;
    const { settings, cjk } = format;
    const fl = settings.floruitWord;
    if (cjk) {
      const suffix = settings.yearSuffix ?? '年';
      const separator = settings.rangeSeparator ?? '～';
      const body =
        'year' in span
          ? formatCjkYear(span.year, settings)
          : `${formatCjkYear(span.start, settings)}${separator}${formatCjkYear(span.end, settings)}`;
      return `${fl}${body}${suffix}`;
    }
    const body =
      'year' in span
        ? formatYearValue(span.year, settings)
        : `${formatYearValue(span.start, settings)}–${formatYearValue(span.end, settings)}`;
    return `${fl} ${body}`;
  }
  const parts = lifeDates(entity);
  const person = entity.kind === 'person';
  return format.cjk ? cjkDateLine(parts, format, person) : westernDateLine(parts, format, person);
};

/** Dates, then the first dynasty or nationality for a person. Null when both are empty. */
export const readingSubtitle = (entity: EntitySummary, dateLine: string | null): string | null => {
  const nationality =
    entity.kind === 'person'
      ? entity.nationalities.map((value) => value.trim()).find(Boolean)
      : undefined;
  if (dateLine && nationality) return `${dateLine} · ${nationality}`;
  return dateLine ?? nationality ?? null;
};

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** A name with its language tag, so the card can set `lang` on it. */
export interface ReadingName {
  text: string;
  lang: string | null;
}

/** Name types, plus `unclassified` for names stored without one (legacy records, imports). */
export type ReadingNameType = NameTypeId | 'unclassified';

export interface ReadingNameLine {
  type: ReadingNameType;
  values: ReadingName[];
}

const READING_NAME_ORDER: ReadingNameType[] = [
  ...ALL_NAME_TYPES.filter((type) => type !== 'primary'),
  'unclassified',
];

const langOf = (entity: EntitySummary, text: string): string | null =>
  entity.nameEntries.find((entry) => entry.text.trim() === text)?.lang ?? null;

/** The heading's name, with its language. */
export const readingPrimaryName = (entity: EntitySummary): ReadingName | null => {
  const text = entity.names[0]?.trim();
  return text ? { text, lang: langOf(entity, text) } : null;
};

/** The heading's romanization, when it differs from the name. */
export const readingRomanizedName = (entity: EntitySummary): ReadingName | null => {
  const text = entity.romanized?.trim();
  if (!text || text === entity.names[0]?.trim()) return null;
  return { text, lang: langOf(entity, text) };
};

/**
 * Every name except the two the heading shows, one group per type, in the
 * canonical type order with untyped names last. Family and given names are
 * listed (from the stored fields when no typed entry carries them), and so is
 * every romanization after the first.
 */
export const readingNameLines = (entity: EntitySummary): ReadingNameLine[] => {
  const primary = entity.names[0]?.trim() ?? '';
  const romanized = entity.romanized?.trim() ?? '';
  const primaryLang = readingPrimaryName(entity)?.lang ?? null;
  const groups = new Map<ReadingNameType, ReadingName[]>();
  const add = (type: ReadingNameType, text: string, lang: string | null) => {
    const values = groups.get(type) ?? [];
    if (!values.some((value) => value.text === text)) values.push({ text, lang });
    groups.set(type, values);
  };

  for (const entry of entity.nameEntries) {
    const text = entry.text.trim();
    if (!text || entry.type === 'primary') continue;
    const type: ReadingNameType = entry.type ?? 'unclassified';
    // The heading already shows these two.
    if ((type === 'unclassified' || type === 'romanization') && text === romanized) continue;
    if (type === 'unclassified' && text === primary) continue;
    add(type, text, entry.lang);
  }
  const family = entity.familyName?.trim();
  if (family && !groups.has('family')) add('family', family, primaryLang);
  const given = entity.givenName?.trim();
  if (given && !groups.has('given')) add('given', given, primaryLang);

  return READING_NAME_ORDER.filter((type) => groups.has(type)).map((type) => ({
    type,
    values: groups.get(type) ?? [],
  }));
};

// ---------------------------------------------------------------------------
// Joining values
// ---------------------------------------------------------------------------

type JoinScript = 'cjk' | 'tibetan' | 'other';

const CJK_TEXT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const TIBETAN_TEXT = /\p{Script=Tibetan}/u;

const joinScriptOf = (text: string): JoinScript => {
  if (CJK_TEXT.test(text)) return 'cjk';
  if (TIBETAN_TEXT.test(text)) return 'tibetan';
  return 'other';
};

/** Chinese and Japanese list separator. */
export const CJK_LIST_SEPARATOR = '、';
/**
 * Tibetan list separator: the shad. Provisional, pending review by a reader
 * of Tibetan.
 */
export const TIBETAN_LIST_SEPARATOR = '། ';

/**
 * Separator for a list of values: 、 when every value is Chinese or Japanese
 * (kana-only names included), the shad when every value is Tibetan, and a
 * comma otherwise, so one Han value never puts 、 between Latin ones.
 */
export const readingSeparator = (values: string[]): string => {
  const scripts = new Set(values.map(joinScriptOf));
  if (scripts.size !== 1) return ', ';
  if (scripts.has('cjk')) return CJK_LIST_SEPARATOR;
  if (scripts.has('tibetan')) return TIBETAN_LIST_SEPARATOR;
  return ', ';
};

export const joinReadingValues = (values: string[]): string =>
  values.join(readingSeparator(values));

/**
 * Fief, posthumous name, and title, joined without spaces when every part is
 * Chinese or Japanese (開國公) and with spaces otherwise. Empty titles are
 * dropped.
 */
export const readingNobleTitles = (entity: EntitySummary): string[] =>
  entity.nobleTitles
    .map((title) => {
      const parts = [title.fief, title.posthumousName, title.title]
        .map((part) => part?.trim() ?? '')
        .filter(Boolean);
      if (parts.length === 0) return title.title?.trim() ?? '';
      return parts.join(parts.every((part) => joinScriptOf(part) === 'cjk') ? '' : ' ');
    })
    .filter((title) => title.length > 0);

export const readingDescription = (entity: EntitySummary): string | null => {
  const text = entity.description?.trim();
  return text ? text : null;
};

/**
 * One stored date for the review list: the year in the interface language's
 * format with its qualifier (`ca. 276`, 約276年, 前551年). Free text that is not
 * a year is shown as stored.
 */
export const readingStoredDate = (
  year: number | null,
  raw: string,
  precision: string | null,
  base: PrecisionBase,
  { settings, cjk }: ReadingDateFormat,
): string => {
  if (year == null) return raw;
  if (cjk) {
    const mark = precision ? localizePrecision(precision, base, settings).replace(/\s+/g, '') : '';
    return `${mark}${formatCjkYear(year, settings)}${settings.yearSuffix ?? '年'}`;
  }
  const mark = precision ? localizePrecision(precision, base, settings).trim() : '';
  const text = formatYearValue(year, settings);
  return mark ? `${mark} ${text}` : text;
};
