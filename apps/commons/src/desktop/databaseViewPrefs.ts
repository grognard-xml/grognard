import type { EntityKind } from '../../../../packages/cwrc-leafwriter/src/autoTagging/entities';
import { ENTITY_KINDS } from '../../../../packages/cwrc-leafwriter/src/autoTagging/entities';

/** Shared with the sidebar database tab and the full Database Window. */
export const KIND_FILTER_STORAGE_KEY = 'grognard:databaseKindFilter';
export const LAST_ENTITY_BY_KIND_STORAGE_KEY = 'grognard:databaseLastEntityByKind';

const KIND_FILTER_VALUES = Object.keys(ENTITY_KINDS) as EntityKind[];
export const DEFAULT_KIND_FILTER: EntityKind = 'person';

export const readStoredKindFilter = (): EntityKind => {
  try {
    const stored = localStorage.getItem(KIND_FILTER_STORAGE_KEY);
    if (stored && (KIND_FILTER_VALUES as string[]).includes(stored)) {
      return stored as EntityKind;
    }
  } catch {
    // Ignore storage access errors (private mode, etc.).
  }
  return DEFAULT_KIND_FILTER;
};

export const writeStoredKindFilter = (kind: EntityKind) => {
  try {
    localStorage.setItem(KIND_FILTER_STORAGE_KEY, kind);
  } catch {
    // Ignore storage access errors.
  }
};

type LastEntityByKind = Partial<Record<EntityKind, string>>;

const readLastEntityMap = (): LastEntityByKind => {
  try {
    const raw = localStorage.getItem(LAST_ENTITY_BY_KIND_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as LastEntityByKind;
  } catch {
    return {};
  }
};

export const readLastEntityId = (kind: EntityKind): string | null => {
  const id = readLastEntityMap()[kind];
  return typeof id === 'string' && id ? id : null;
};

export const writeLastEntityId = (kind: EntityKind, id: string) => {
  try {
    const next = { ...readLastEntityMap(), [kind]: id };
    localStorage.setItem(LAST_ENTITY_BY_KIND_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage access errors.
  }
};

/** Columns the database-window entity table can show. `name` is always visible. */
export type DatabaseListColumnId =
  'name' | 'romanized' | 'dates' | 'authority' | 'authors' | 'adminLevel' | 'subtype';

export const LIST_COLUMN_ORDER: DatabaseListColumnId[] = [
  'name',
  'romanized',
  'dates',
  'authority',
  'authors',
  'adminLevel',
  'subtype',
];

const LIST_COLUMN_IDS = new Set<string>(LIST_COLUMN_ORDER);

/** Default visible columns for each entity kind. Name is always included. */
export const DEFAULT_LIST_COLUMNS: Record<EntityKind, DatabaseListColumnId[]> = {
  person: ['name', 'romanized', 'dates', 'authority'],
  place: ['name', 'adminLevel'],
  work: ['name', 'authors', 'dates'],
  org: ['name', 'romanized'],
  office: ['name', 'romanized'],
  thing: ['name', 'subtype'],
};

export const LIST_COLUMNS_STORAGE_KEY = 'grognard:databaseListColumns';

/** Drop unknown ids, force `name` on, and keep the canonical column order. */
export const normalizeListColumns = (kind: EntityKind, stored: unknown): DatabaseListColumnId[] => {
  if (!Array.isArray(stored)) return [...DEFAULT_LIST_COLUMNS[kind]];
  const picked = new Set<DatabaseListColumnId>();
  for (const item of stored) {
    if (typeof item === 'string' && LIST_COLUMN_IDS.has(item)) {
      picked.add(item as DatabaseListColumnId);
    }
  }
  if (picked.size === 0) return [...DEFAULT_LIST_COLUMNS[kind]];
  picked.add('name');
  return LIST_COLUMN_ORDER.filter((column) => picked.has(column));
};

const readListColumnMap = (): Partial<Record<EntityKind, unknown>> => {
  try {
    const raw = localStorage.getItem(LIST_COLUMNS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Partial<Record<EntityKind, unknown>>;
  } catch {
    return {};
  }
};

export const readStoredListColumns = (kind: EntityKind): DatabaseListColumnId[] => {
  const stored = readListColumnMap()[kind];
  if (stored === undefined) return [...DEFAULT_LIST_COLUMNS[kind]];
  return normalizeListColumns(kind, stored);
};

export const writeStoredListColumns = (kind: EntityKind, columns: DatabaseListColumnId[]) => {
  try {
    const next = { ...readListColumnMap(), [kind]: normalizeListColumns(kind, columns) };
    localStorage.setItem(LIST_COLUMNS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage access errors.
  }
};

/**
 * Turn a column on or off for one entity kind. Name stays on, and the result
 * stays in canonical order. Never falls back to another kind's defaults.
 */
export const toggleListColumn = (
  kind: EntityKind,
  columns: DatabaseListColumnId[],
  column: DatabaseListColumnId,
): DatabaseListColumnId[] => {
  if (column === 'name') return normalizeListColumns(kind, columns);
  const next = columns.includes(column)
    ? columns.filter((item) => item !== column)
    : [...columns, column];
  // `next` always holds at least `name` after normalizing; keep it explicit so an
  // empty input means "name only", not "this kind's defaults".
  return normalizeListColumns(kind, ['name', ...next]);
};

/** Widths in px the user dragged columns to. A column without one shares the free space. */
export type DatabaseListColumnWidths = Partial<Record<DatabaseListColumnId, number>>;

export const MIN_LIST_COLUMN_WIDTH = 48;
export const MAX_LIST_COLUMN_WIDTH = 1200;
export const LIST_COLUMN_WIDTHS_STORAGE_KEY = 'grognard:databaseListColumnWidths';

export const clampListColumnWidth = (width: number): number =>
  Math.round(Math.min(MAX_LIST_COLUMN_WIDTH, Math.max(MIN_LIST_COLUMN_WIDTH, width)));

/** Keep known columns with a finite width, clamped. Anything else is dropped. */
export const normalizeListColumnWidths = (stored: unknown): DatabaseListColumnWidths => {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const widths: DatabaseListColumnWidths = {};
  for (const [column, width] of Object.entries(stored as Record<string, unknown>)) {
    if (!LIST_COLUMN_IDS.has(column) || typeof width !== 'number' || !Number.isFinite(width)) {
      continue;
    }
    widths[column as DatabaseListColumnId] = clampListColumnWidth(width);
  }
  return widths;
};

export const readStoredListColumnWidths = (): DatabaseListColumnWidths => {
  try {
    const raw = localStorage.getItem(LIST_COLUMN_WIDTHS_STORAGE_KEY);
    return raw ? normalizeListColumnWidths(JSON.parse(raw) as unknown) : {};
  } catch {
    return {};
  }
};

export const writeStoredListColumnWidths = (widths: DatabaseListColumnWidths) => {
  try {
    localStorage.setItem(
      LIST_COLUMN_WIDTHS_STORAGE_KEY,
      JSON.stringify(normalizeListColumnWidths(widths)),
    );
  } catch {
    // Ignore storage access errors.
  }
};

export const DEFAULT_LEFT_PANE_WIDTH = 440;
export const DEFAULT_RIGHT_PANE_WIDTH = 300;
export const MIN_LEFT_PANE_WIDTH = 220;
export const MIN_RIGHT_PANE_WIDTH = 200;
/** Keep the centre card readable while a divider is dragged. */
export const MIN_CENTER_PANE_WIDTH = 280;
export const NOTES_RAIL_WIDTH = 28;

/** Width of each draggable divider between panes. */
export const PANE_DIVIDER_WIDTH = 6;

export const PANE_LAYOUT_STORAGE_KEY = 'grognard:databaseWindowPanes';

export interface DatabasePaneLayout {
  leftWidth: number;
  rightWidth: number;
  notesCollapsed: boolean;
}

const readPaneWidth = (value: unknown, fallback: number, min: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.round(value));
};

export const readStoredPaneLayout = (): DatabasePaneLayout => {
  const fallback: DatabasePaneLayout = {
    leftWidth: DEFAULT_LEFT_PANE_WIDTH,
    rightWidth: DEFAULT_RIGHT_PANE_WIDTH,
    notesCollapsed: false,
  };
  try {
    const raw = localStorage.getItem(PANE_LAYOUT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    const record = parsed as Partial<DatabasePaneLayout>;
    return {
      leftWidth: readPaneWidth(record.leftWidth, fallback.leftWidth, MIN_LEFT_PANE_WIDTH),
      rightWidth: readPaneWidth(record.rightWidth, fallback.rightWidth, MIN_RIGHT_PANE_WIDTH),
      notesCollapsed: record.notesCollapsed === true,
    };
  } catch {
    return fallback;
  }
};

export interface FittedPaneWidths {
  leftWidth: number;
  /** Rendered width of the right column: the rail width when notes are collapsed. */
  rightWidth: number;
}

/**
 * Shrink the saved widths so the centre keeps MIN_CENTER_PANE_WIDTH in a
 * container of `containerWidth` px. The notes column gives way first, then the
 * list; neither goes below its own minimum. The saved layout is not changed, so
 * widening the window again restores it. A width of 0 (not measured yet)
 * returns the saved widths.
 */
export const fitPaneLayout = (
  layout: DatabasePaneLayout,
  containerWidth: number,
): FittedPaneWidths => {
  const savedRight = layout.notesCollapsed ? NOTES_RAIL_WIDTH : layout.rightWidth;
  if (!(containerWidth > 0)) return { leftWidth: layout.leftWidth, rightWidth: savedRight };

  const dividers = layout.notesCollapsed ? PANE_DIVIDER_WIDTH : PANE_DIVIDER_WIDTH * 2;
  const available = containerWidth - dividers - MIN_CENTER_PANE_WIDTH;
  let left = layout.leftWidth;
  let right = savedRight;
  let excess = left + right - available;
  if (excess > 0 && !layout.notesCollapsed) {
    const give = Math.min(excess, right - MIN_RIGHT_PANE_WIDTH);
    if (give > 0) {
      right -= give;
      excess -= give;
    }
  }
  if (excess > 0) {
    const give = Math.min(excess, left - MIN_LEFT_PANE_WIDTH);
    if (give > 0) left -= give;
  }
  return { leftWidth: Math.round(left), rightWidth: Math.round(right) };
};

export const writeStoredPaneLayout = (layout: DatabasePaneLayout) => {
  try {
    localStorage.setItem(
      PANE_LAYOUT_STORAGE_KEY,
      JSON.stringify({
        leftWidth: Math.max(MIN_LEFT_PANE_WIDTH, Math.round(layout.leftWidth)),
        rightWidth: Math.max(MIN_RIGHT_PANE_WIDTH, Math.round(layout.rightWidth)),
        notesCollapsed: layout.notesCollapsed === true,
      }),
    );
  } catch {
    // Ignore storage access errors.
  }
};

/** Prefer the last opened entity for this kind; otherwise the first in the list. */
export const pickDefaultEntityId = <T extends { id: string; kind: EntityKind }>(
  entities: T[],
  kind: EntityKind,
): string | null => {
  const inKind = entities.filter((entity) => entity.kind === kind);
  if (inKind.length === 0) return null;
  const preferred = readLastEntityId(kind);
  if (preferred && inKind.some((entity) => entity.id === preferred)) return preferred;
  return inKind[0]?.id ?? null;
};
