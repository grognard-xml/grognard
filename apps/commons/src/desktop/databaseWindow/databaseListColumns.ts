import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import type { DatabaseListColumnId, DatabaseListColumnWidths } from '../databaseViewPrefs';

export interface DatabaseListSort {
  column: DatabaseListColumnId;
  direction: 'asc' | 'desc';
}

/**
 * Shared by the header and each virtualized row so the cells line up. A column
 * the user resized keeps its width; the others share what is left.
 */
export const listGridTemplate = (
  columns: DatabaseListColumnId[],
  widths: DatabaseListColumnWidths = {},
): string =>
  columns
    .map((column) => {
      const width = widths[column];
      if (width !== undefined) return `${width}px`;
      return column === 'name' ? 'minmax(72px, 1.6fr)' : 'minmax(48px, 1fr)';
    })
    .join(' ');

const dateText = (entity: EntitySummary): string => {
  if (entity.startYear == null && entity.endYear == null) return '';
  return `${entity.startYear ?? '?'}–${entity.endYear ?? '?'}`;
};

/** Plain text for one table cell. Empty string means the field has no value. */
export const columnCellText = (entity: EntitySummary, column: DatabaseListColumnId): string => {
  switch (column) {
    case 'name':
      return entity.names[0]?.trim() || '(unnamed)';
    case 'romanized':
      return entity.romanized?.trim() ?? '';
    case 'dates':
      return dateText(entity);
    case 'authority':
      return entity.authorities[0]?.value?.trim() ?? '';
    case 'authors':
      return entity.authors
        .map((author) => author.name.trim())
        .filter((name) => name.length > 0)
        .join(', ');
    case 'adminLevel':
      return entity.adminLevel?.level?.trim() ?? '';
    case 'subtype':
      return entity.subtype?.trim() ?? '';
    default:
      return '';
  }
};

/**
 * One shared collator. `localeCompare` with options builds collation state on
 * every call, which made a 50k-row sort take seconds instead of ~100 ms.
 */
const textCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** Sort a copy of the list by start year, then end year. Undated rows go last. */
const sortByDates = (entities: EntitySummary[], sign: 1 | -1): EntitySummary[] => {
  const dated: EntitySummary[] = [];
  const undated: EntitySummary[] = [];
  for (const entity of entities) {
    if (entity.startYear == null && entity.endYear == null) undated.push(entity);
    else dated.push(entity);
  }
  dated.sort((a, b) => {
    const start = (a.startYear ?? a.endYear ?? 0) - (b.startYear ?? b.endYear ?? 0);
    if (start !== 0) return sign * start;
    return sign * ((a.endYear ?? a.startYear ?? 0) - (b.endYear ?? b.startYear ?? 0));
  });
  return dated.concat(undated);
};

/**
 * Sort a copy of the list. Rows with no value in the sort column stay at the
 * bottom in both directions, so a descending sort does not bury filled rows.
 * Each row's cell text is built once, not once per comparison.
 */
export const sortEntities = (
  entities: EntitySummary[],
  column: DatabaseListColumnId,
  direction: 'asc' | 'desc',
): EntitySummary[] => {
  const sign = direction === 'asc' ? 1 : -1;
  if (column === 'dates') return sortByDates(entities, sign);

  const filled: { entity: EntitySummary; key: string }[] = [];
  const empty: EntitySummary[] = [];
  for (const entity of entities) {
    const key = columnCellText(entity, column);
    // The name column always has text ('(unnamed)' at worst).
    if (key === '') empty.push(entity);
    else filled.push({ entity, key });
  }
  filled.sort((a, b) => sign * textCollator.compare(a.key, b.key));
  const sorted = filled.map((item) => item.entity);
  for (const entity of empty) sorted.push(entity);
  return sorted;
};
