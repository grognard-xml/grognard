import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import ListItemButton from '@mui/material/ListItemButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
} from 'react';
import { useTranslation } from 'react-i18next';
import { List as VirtualList } from 'react-window';
import type { RowComponentProps } from 'react-window';
import { foldForSearch } from '../../../../../packages/cwrc-leafwriter/src/utilities/romanize';
import type { EntityKind } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entities';
import { readPersistedAuthoritySettings } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/authoritySettings';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import type {
  AutoCleanPreviewItem,
  EntityStore,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityStore';
import {
  LIST_COLUMN_ORDER,
  MIN_CENTER_PANE_WIDTH,
  MIN_LEFT_PANE_WIDTH,
  MIN_RIGHT_PANE_WIDTH,
  PANE_DIVIDER_WIDTH,
  clampListColumnWidth,
  fitPaneLayout,
  pickDefaultEntityId,
  readStoredKindFilter,
  readStoredListColumns,
  readStoredListColumnWidths,
  readStoredPaneLayout,
  toggleListColumn,
  writeLastEntityId,
  writeStoredKindFilter,
  writeStoredListColumns,
  writeStoredListColumnWidths,
  writeStoredPaneLayout,
  type DatabaseListColumnId,
  type DatabaseListColumnWidths,
  type DatabasePaneLayout,
  type FittedPaneWidths,
} from '../databaseViewPrefs';
import {
  columnCellText,
  listGridTemplate,
  sortEntities,
  type DatabaseListSort,
} from './databaseListColumns';
import { getActiveProjectBundle } from '../activeProjectBundle';
import { readTranslationSettings } from '../translationSettings';
import {
  applyHygieneFinding,
  previewAutoCleanFindings,
  authorityPeerToCompareCard,
  entityToCompareCard,
  harvestProposalToCompareCard,
  findingsFromAuthorityDuplicates,
  findingsFromHarvest,
  collectHarvestedWrappers,
  buildPersonPackLookupIndex,
  descriptionFromPackIndex,
  lookupPackPeers,
  scanBadPrimary,
  scanEmptyDescription,
  scanMissingFamilyOrGiven,
  scanNearDuplicates,
  scanRejectedBlockingGoodName,
  scanUnlinkedAuthorityHits,
  corroboratePackPeer,
  type HygieneFinding,
  type HygienePeer,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/hygiene';
import { extractRegisteredEntityData } from '../../../../../packages/cwrc-leafwriter/src/plugins/entityDataExtractors';
import {
  applyBackfillOperations,
  backfillEntitiesSqlite,
  describeBackfillOperations,
  selectBackfillOperations,
  type BackfillOperation,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/sqliteAuthorityBackfill';
import { AUTHORITY_PACKS } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/packPaths';
import { packRowsByIdsReader } from '../../../../../packages/cwrc-leafwriter/src/services/authority-pack-lookup';
import { entitySummaryFromSqlite } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/sqliteSummary';
import {
  PlaceComparisonMap,
  type MapPin,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/mapView/PlaceComparisonMap';
import { useActions, useAppState } from '@src/overmind';
import { BackgroundJobBanner, useBackgroundJob, yieldToUi } from './BackgroundJobBanner';
import { EntityCompareCard } from './EntityCompareCard';
import { EntityEditCard } from './EntityEditCard';
import { EntityOccurrencePanel } from './EntityOccurrencePanel';
import { EntityReadingCard } from './EntityReadingCard';
import { OriginGroupsDialog } from './OriginGroupsDialog';
import { CurationPreviewDialog, type CurationPreviewLine } from './CurationPreviewDialog';
import {
  joinReadingValues,
  readingDateFormatFor,
  readingStoredDate,
  type ReadingDateFormat,
} from './readingCard';
import type { ReviewAction } from './EntityReviewSection';
import type { ReviewRow } from './reviewRows';
import { applyFieldUndo, type FieldUndo } from './entityFieldWriters';
import { isImeKeyboardEvent } from '../tagging/ime';
import { EntityNoteEditor } from './EntityNoteEditor';
import { loadDatabaseWindowEntities } from './loadEntities';

type DatabaseView = 'project' | 'central';
type MainPane = 'detail' | 'issues';

/** Cheap yield for CPU-bound loops (no forced double paint). */
const yieldCpu = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const hasCbdbOrDila = (entity: EntitySummary): boolean =>
  entity.authorities.some((auth) => {
    const type = auth.type.toLowerCase();
    return type === 'cbdb' || type === 'dila';
  });

/** One text line. The old 56px row only drew a single concatenated label. */
const DATABASE_ENTITY_ROW_HEIGHT = 32;

const COLUMN_LABEL_KEY: Record<DatabaseListColumnId, string> = {
  name: 'column_name',
  romanized: 'column_romanized',
  dates: 'column_dates',
  authority: 'column_authority',
  authors: 'column_authors',
  adminLevel: 'column_admin_level',
  subtype: 'column_subtype',
};

interface DatabaseEntityRowData {
  entities: EntitySummary[];
  /** Rows saved in the edit form since the list was last sorted. */
  rowPatches: ReadonlyMap<string, EntitySummary>;
  columns: DatabaseListColumnId[];
  selectedIdSet: Set<string>;
  onSelect: (id: string, event: React.MouseEvent) => void;
}

/**
 * Shared by every row: one constant object, so the styles are worked out once.
 * Cells are plain spans styled from here instead of one MUI Typography each.
 * The column template is the list's `--db-list-grid` variable, so a column
 * drag rewrites one property instead of re-rendering every row.
 */
const DATABASE_ENTITY_ROW_SX = {
  display: 'grid',
  alignItems: 'center',
  columnGap: 1,
  borderBottom: 1,
  borderColor: 'divider',
  py: 0,
  minHeight: DATABASE_ENTITY_ROW_HEIGHT,
  '& > span': {
    typography: 'body2',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
} as const;

/** Arrow keys move a divider or column edge by this many px; with Shift, by the larger step. */
const PANE_KEY_STEP = 16;
const PANE_KEY_STEP_LARGE = 64;

const NO_ROW_PATCHES: ReadonlyMap<string, EntitySummary> = new Map();

/** CSS variable holding the table's column template, shared by header and rows. */
const LIST_GRID_VAR = '--db-list-grid';

/** Sits in the gap after a header cell; a 1px line shows on hover and focus. */
const COLUMN_RESIZE_HANDLE_SX = {
  position: 'absolute',
  top: 0,
  bottom: 0,
  right: -8,
  width: 8,
  zIndex: 1,
  cursor: 'col-resize',
  touchAction: 'none',
  outline: 'none',
  '&::after': {
    content: '""',
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 3,
    width: 2,
    borderRadius: 1,
    bgcolor: 'transparent',
  },
  '&:hover::after': { bgcolor: 'divider' },
  '&:focus-visible::after': { bgcolor: 'primary.main' },
} as const;

/**
 * Drag to resize a column, arrow keys to nudge it (Shift for larger steps),
 * double-click or Delete to give it back its share of the free space.
 */
const ColumnResizeHandle = memo(function ColumnResizeHandle({
  column,
  label,
  width,
  onPointerDown,
  onSetWidth,
}: {
  column: DatabaseListColumnId;
  label: string;
  width: number | null;
  onPointerDown: (column: DatabaseListColumnId, event: React.PointerEvent<HTMLDivElement>) => void;
  onSetWidth: (column: DatabaseListColumnId, width: number | null) => void;
}) {
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? PANE_KEY_STEP_LARGE : PANE_KEY_STEP;
    const current = width ?? event.currentTarget.parentElement?.getBoundingClientRect().width;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      onSetWidth(column, null);
      return;
    }
    if (current === undefined) return;
    if (event.key === 'ArrowRight') onSetWidth(column, current + step);
    else if (event.key === 'ArrowLeft') onSetWidth(column, current - step);
    else return;
    event.preventDefault();
  };
  return (
    <Box
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width ?? undefined}
      onPointerDown={(event) => onPointerDown(column, event)}
      onDoubleClick={() => onSetWidth(column, null)}
      onKeyDown={onKeyDown}
      sx={COLUMN_RESIZE_HANDLE_SX}
    />
  );
});

/** Stable row component for react-window (must not be recreated each render). */
function DatabaseEntityRow({
  index,
  style,
  entities,
  columns,
  selectedIdSet,
  onSelect,
  rowPatches,
}: RowComponentProps<DatabaseEntityRowData>) {
  const listed = entities[index];
  const entity = listed ? (rowPatches.get(listed.id) ?? listed) : undefined;
  if (!entity) return null;
  return (
    <ListItemButton
      style={{ ...style, gridTemplateColumns: `var(${LIST_GRID_VAR})` }}
      dense
      disableRipple
      selected={selectedIdSet.has(entity.id)}
      onClick={(event) => onSelect(entity.id, event)}
      sx={DATABASE_ENTITY_ROW_SX}
    >
      {columns.map((column) => (
        <span key={column}>{columnCellText(entity, column) || '—'}</span>
      ))}
    </ListItemButton>
  );
}

/**
 * Virtualized sidebar list — only ~20–40 DOM rows exist at once.
 * Mounting tens of thousands of ListItemButtons made every click a multi-second
 * hit-test / React reconcile (see Performance panel “Hit test” ~1s).
 */
const DatabaseEntityList = memo(function DatabaseEntityList({
  entities,
  filtered,
  selectedIds,
  loading,
  columns,
  sort,
  onToggleColumn,
  onSort,
  onSelect,
  onSelectAllFiltered,
  onClearSelection,
  rowPatches,
}: {
  entities: EntitySummary[];
  rowPatches: ReadonlyMap<string, EntitySummary>;
  filtered: EntitySummary[];
  selectedIds: string[];
  loading: boolean;
  columns: DatabaseListColumnId[];
  sort: DatabaseListSort | null;
  onToggleColumn: (column: DatabaseListColumnId) => void;
  onSort: (column: DatabaseListColumnId) => void;
  onSelect: (id: string, event: React.MouseEvent) => void;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
}) {
  const { t } = useTranslation();
  const [columnMenuAnchor, setColumnMenuAnchor] = useState<HTMLElement | null>(null);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const [columnWidths, setColumnWidths] = useState(readStoredListColumnWidths);
  const columnWidthsRef = useRef(columnWidths);
  columnWidthsRef.current = columnWidths;
  const listRef = useRef<HTMLDivElement>(null);
  const gridTemplate = useMemo(
    () => listGridTemplate(columns, columnWidths),
    [columns, columnWidths],
  );
  const commitColumnWidths = useCallback((next: DatabaseListColumnWidths) => {
    columnWidthsRef.current = next;
    setColumnWidths(next);
    writeStoredListColumnWidths(next);
  }, []);
  const setColumnWidth = useCallback(
    (column: DatabaseListColumnId, width: number | null) => {
      const next = { ...columnWidthsRef.current };
      if (width === null) delete next[column];
      else next[column] = clampListColumnWidth(width);
      commitColumnWidths(next);
    },
    [commitColumnWidths],
  );
  // Dragging writes the template straight to the list's CSS variable once per
  // frame; React state (and storage) is updated once, on release.
  const startColumnResize = useCallback(
    (column: DatabaseListColumnId, event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const handle = event.currentTarget;
      const cell = handle.parentElement;
      if (!cell) return;
      const startX = event.clientX;
      const startWidth = cell.getBoundingClientRect().width;
      let width = clampListColumnWidth(startWidth);
      let frame = 0;
      const apply = () => {
        frame = 0;
        listRef.current?.style.setProperty(
          LIST_GRID_VAR,
          listGridTemplate(columns, { ...columnWidthsRef.current, [column]: width }),
        );
      };
      const onMove = (moveEvent: PointerEvent) => {
        width = clampListColumnWidth(startWidth + moveEvent.clientX - startX);
        if (!frame) frame = requestAnimationFrame(apply);
      };
      const onEnd = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onEnd);
        handle.removeEventListener('pointercancel', onEnd);
        if (frame) cancelAnimationFrame(frame);
        setColumnWidth(column, width);
      };
      handle.setPointerCapture(event.pointerId);
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onEnd);
      handle.addEventListener('pointercancel', onEnd);
    },
    [columns, setColumnWidth],
  );
  const rowProps = useMemo(
    () => ({ entities: filtered, columns, selectedIdSet, onSelect, rowPatches }),
    [filtered, columns, selectedIdSet, onSelect, rowPatches],
  );
  const selectedInFilter = useMemo(
    () => filtered.filter((entity) => selectedIdSet.has(entity.id)).length,
    [filtered, selectedIdSet],
  );

  if (entities.length === 0 && loading) {
    return (
      <Box sx={{ p: 2, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress size={24} />
      </Box>
    );
  }
  if (filtered.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
        No entities
      </Typography>
    );
  }
  return (
    <Box
      ref={listRef}
      style={{ [LIST_GRID_VAR]: gridTemplate } as React.CSSProperties}
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}
    >
      <Stack
        direction="row"
        spacing={0.5}
        alignItems="center"
        sx={{ px: 1, py: 0.5, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}
      >
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
          {selectedInFilter > 0 ? `${selectedInFilter} selected` : `${filtered.length} shown`}
        </Typography>
        <Button size="small" onClick={onSelectAllFiltered} sx={{ minWidth: 0, px: 0.75 }}>
          All
        </Button>
        <Button
          size="small"
          onClick={onClearSelection}
          disabled={selectedIds.length === 0}
          sx={{ minWidth: 0, px: 0.75 }}
        >
          Clear
        </Button>
        <Button
          size="small"
          onClick={(event) => setColumnMenuAnchor(event.currentTarget)}
          sx={{ minWidth: 0, px: 0.75 }}
        >
          {t('LWC.desktop.database_window.columns')}
        </Button>
        <Menu
          anchorEl={columnMenuAnchor}
          open={Boolean(columnMenuAnchor)}
          onClose={() => setColumnMenuAnchor(null)}
        >
          {LIST_COLUMN_ORDER.map((column) => (
            <MenuItem
              key={column}
              disabled={column === 'name'}
              onClick={() => onToggleColumn(column)}
            >
              <Checkbox
                size="small"
                checked={columns.includes(column)}
                tabIndex={-1}
                disableRipple
                sx={{ p: 0.5, mr: 1, pointerEvents: 'none' }}
              />
              {t(`LWC.desktop.database_window.${COLUMN_LABEL_KEY[column]}`)}
            </MenuItem>
          ))}
        </Menu>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: `var(${LIST_GRID_VAR})`,
          columnGap: 1,
          px: 2,
          py: 0.25,
          borderBottom: 1,
          borderColor: 'divider',
          flexShrink: 0,
        }}
      >
        {columns.map((column) => {
          const active = sort?.column === column;
          const mark = !active ? '' : sort.direction === 'asc' ? ' ↑' : ' ↓';
          const label = t(`LWC.desktop.database_window.${COLUMN_LABEL_KEY[column]}`);
          return (
            <Box key={column} sx={{ position: 'relative', minWidth: 0, display: 'flex' }}>
              <Button
                size="small"
                onClick={() => onSort(column)}
                sx={{
                  minWidth: 0,
                  flex: 1,
                  px: 0,
                  justifyContent: 'flex-start',
                  color: 'text.secondary',
                  fontWeight: 600,
                }}
              >
                <Typography variant="caption" noWrap component="span" sx={{ fontWeight: 600 }}>
                  {`${label}${mark}`}
                </Typography>
              </Button>
              <ColumnResizeHandle
                column={column}
                label={t('LWC.desktop.database_window.resize_column', { column: label })}
                width={columnWidths[column] ?? null}
                onPointerDown={startColumnResize}
                onSetWidth={setColumnWidth}
              />
            </Box>
          );
        })}
      </Box>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        <VirtualList
          rowComponent={DatabaseEntityRow}
          rowCount={filtered.length}
          rowHeight={DATABASE_ENTITY_ROW_HEIGHT}
          rowProps={rowProps}
          style={{ height: '100%', width: '100%' }}
        />
      </Box>
    </Box>
  );
});

const NO_PREVIEW_LINES: CurationPreviewLine[] = [];

/** A Backfill date in the interface's date format: one year, or a span. */
function previewYears(
  years: { start: number | null; end: number | null },
  format: ReadingDateFormat,
): string {
  const one = (year: number | null) =>
    year == null ? '' : readingStoredDate(year, String(year), null, 'b', format);
  if (years.start != null && years.end != null && years.start !== years.end) {
    return `${one(years.start)}${format.cjk ? (format.settings.rangeSeparator ?? '～') : '–'}${one(
      years.end,
    )}`;
  }
  return one(years.start ?? years.end);
}

const KIND_LABEL: Record<EntityKind, string> = {
  person: 'Person',
  place: 'Place',
  org: 'Organization',
  work: 'Work',
  office: 'Office',
  thing: 'Thing',
};

const findingKindLabel = (kind: HygieneFinding['kind']): string => {
  switch (kind) {
    case 'familyPrefixedAltName':
      return '姓 on 字/號/法號';
    case 'missingFamilyOrGiven':
      return 'Missing 姓/名';
    case 'badRomanization':
      return 'Romanization';
    case 'badPrimary':
      return 'Primary name';
    case 'emptyDescription':
      return 'Empty description';
    case 'rejectedBlockingGoodName':
      return 'Rejected name';
    case 'authorityIdDuplicate':
      return 'Authority duplicate';
    case 'nearDuplicate':
      return 'Near duplicate';
    case 'unlinkedAuthorityHit':
      return 'Unlinked authority';
    case 'harvestWrapper':
      return 'Harvest';
    default:
      return kind;
  }
};

const highlightForFinding = (finding: HygieneFinding): string[] => {
  switch (finding.kind) {
    case 'familyPrefixedAltName':
      return ['otherNames'];
    case 'missingFamilyOrGiven':
      return ['familyName', 'givenName'];
    case 'badRomanization':
      return ['romanized'];
    case 'badPrimary':
      return ['primary'];
    case 'emptyDescription':
      return ['description'];
    case 'rejectedBlockingGoodName':
      return ['otherNames'];
    case 'unlinkedAuthorityHit':
      return ['authorities'];
    case 'harvestWrapper':
      return ['nationalities', 'origins', 'roles', 'nobleTitles'];
    default:
      return [];
  }
};

interface PendingApply {
  finding: HygieneFinding;
  keepId?: string;
}

/**
 * Issue kinds safe to accept en masse without per-item judgment.
 * 姓 on 字/號/法號 is mechanical once the scanner has identified the prefix.
 */
const BULK_ACCEPT_KINDS = new Set<HygieneFinding['kind']>(['familyPrefixedAltName']);

/** Optimistic in-memory update so the review cards stay accurate before Save. */
function applyFindingLocally(entity: EntitySummary, finding: HygieneFinding): EntitySummary {
  const p = finding.proposal;
  if (p.action === 'stripAltName') {
    return {
      ...entity,
      names: entity.names.map((name) => (name === p.fromText ? p.toText : name)),
      nameEntries: entity.nameEntries.map((entry) =>
        entry.text === p.fromText ? { ...entry, text: p.toText } : entry,
      ),
    };
  }
  if (p.action === 'setRomanized') {
    return { ...entity, romanized: p.text };
  }
  if (p.action === 'renamePrimary') {
    return {
      ...entity,
      names: [p.text, ...entity.names.slice(1)],
      nameEntries:
        entity.nameEntries.length > 0
          ? [{ ...entity.nameEntries[0]!, text: p.text }, ...entity.nameEntries.slice(1)]
          : entity.nameEntries,
    };
  }
  if (p.action === 'setDescription') {
    return { ...entity, description: p.text };
  }
  if (p.action === 'setFamilyGiven') {
    return {
      ...entity,
      familyName: p.familyName,
      givenName: p.givenName,
      romanized: p.romanizedName ?? entity.romanized,
    };
  }
  if (p.action === 'attachAuthority') {
    if (
      entity.authorities.some(
        (auth) =>
          auth.type.toLowerCase() === p.authorityType.toLowerCase() &&
          auth.value === p.authorityValue,
      )
    ) {
      return entity;
    }
    return {
      ...entity,
      authorities: [...entity.authorities, { type: p.authorityType, value: p.authorityValue }],
    };
  }
  return entity;
}

const clampPane = (value: number, min: number, max: number): number => {
  const rounded = Math.round(value);
  if (max < min) return min;
  return Math.min(max, Math.max(min, rounded));
};

/**
 * How wide one side pane may be, given the other pane's drawn width, so the
 * centre keeps MIN_CENTER_PANE_WIDTH. Before the container is measured the
 * upper bound is open.
 */
const paneBounds = (
  edge: 'left' | 'right',
  fitted: FittedPaneWidths,
  containerWidth: number,
  notesCollapsed: boolean,
): { min: number; max: number } => {
  const min = edge === 'left' ? MIN_LEFT_PANE_WIDTH : MIN_RIGHT_PANE_WIDTH;
  if (!(containerWidth > 0)) return { min, max: Number.MAX_SAFE_INTEGER };
  const dividers = notesCollapsed ? PANE_DIVIDER_WIDTH : PANE_DIVIDER_WIDTH * 2;
  const other = edge === 'left' ? fitted.rightWidth : fitted.leftWidth;
  return { min, max: containerWidth - dividers - MIN_CENTER_PANE_WIDTH - other };
};

/** Wait this long after the selection last changed before loading its note. */
const NOTE_FOLLOW_DELAY_MS = 150;

/** Skip re-rendering the note editor when only unrelated window state changed. */
const MemoEntityNoteEditor = memo(EntityNoteEditor);

const PANE_DIVIDER_SX = {
  width: PANE_DIVIDER_WIDTH,
  flexShrink: 0,
  position: 'relative',
  // The rule between panes; the divider stays wide enough to grab.
  '&::before': {
    content: '""',
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: '1px',
    bgcolor: 'divider',
  },
  cursor: 'col-resize',
  touchAction: 'none',
  userSelect: 'none',
  bgcolor: 'transparent',
  outline: 'none',
  '&:hover': { bgcolor: 'action.hover' },
  '&:focus-visible': { bgcolor: 'primary.main' },
} as const;

/**
 * Draggable, keyboard-operable divider (WAI-ARIA focusable separator).
 * `edge` says which pane it sizes; `onResize` gets the pane's change in px.
 */
const PaneDivider = memo(function PaneDivider({
  edge,
  label,
  value,
  min,
  max,
  onPointerDown,
  onResize,
}: {
  edge: 'left' | 'right';
  label: string;
  value: number;
  min: number;
  max: number;
  onPointerDown: (edge: 'left' | 'right', event: React.PointerEvent<HTMLDivElement>) => void;
  onResize: (edge: 'left' | 'right', delta: number) => void;
}) {
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? PANE_KEY_STEP_LARGE : PANE_KEY_STEP;
    // ArrowRight moves the divider right: wider list, narrower notes.
    const toward = edge === 'left' ? 1 : -1;
    let delta: number | null = null;
    if (event.key === 'ArrowRight') delta = step * toward;
    else if (event.key === 'ArrowLeft') delta = -step * toward;
    else if (event.key === 'Home') delta = min - value;
    else if (event.key === 'End') delta = max - value;
    if (delta === null) return;
    event.preventDefault();
    onResize(edge, delta);
  };
  return (
    <Box
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={Math.max(min, max)}
      onPointerDown={(event) => onPointerDown(edge, event)}
      onKeyDown={onKeyDown}
      sx={PANE_DIVIDER_SX}
    />
  );
});

function DatabaseMaintenancePanel({
  jobRunning,
  hasStore,
  selectedCount,
  hasProject,
  onBackfill,
  onAutoClean,
  onPlaces,
  onScans,
  onHarvest,
}: {
  jobRunning: boolean;
  hasStore: boolean;
  selectedCount: number;
  hasProject: boolean;
  onBackfill: () => void;
  onAutoClean: () => void;
  onPlaces: () => void;
  onScans: () => void;
  onHarvest: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} sx={{ pb: 2, borderBottom: 1, borderColor: 'divider' }}>
      <Typography variant="subtitle2">
        {t('LWC.desktop.database_window.maintenance_title')}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {t('LWC.desktop.database_window.maintenance_intro')}
      </Typography>
      <Stack spacing={0.5}>
        <Button
          fullWidth
          size="small"
          variant="outlined"
          onClick={onBackfill}
          disabled={jobRunning || !hasStore || selectedCount === 0}
        >
          {selectedCount > 0
            ? t('LWC.desktop.database_window.backfill_count', { count: selectedCount })
            : t('LWC.desktop.database_window.backfill')}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {selectedCount > 0
            ? t('LWC.desktop.database_window.backfill_hint_selected', { count: selectedCount })
            : t('LWC.desktop.database_window.backfill_hint_none')}
        </Typography>
      </Stack>
      <Stack spacing={0.5}>
        <Button
          fullWidth
          size="small"
          variant="outlined"
          color="warning"
          onClick={onAutoClean}
          disabled={jobRunning || !hasStore}
        >
          {t('LWC.desktop.database_window.auto_clean')}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {t('LWC.desktop.database_window.auto_clean_hint')}
        </Typography>
      </Stack>
      <Stack spacing={0.5}>
        <Button
          fullWidth
          size="small"
          variant="outlined"
          onClick={onPlaces}
          disabled={jobRunning || !hasStore}
        >
          {t('LWC.desktop.database_window.origin_groups_button')}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {t('LWC.desktop.database_window.origin_groups_button_hint')}
        </Typography>
      </Stack>
      <Stack spacing={0.5}>
        <Button
          fullWidth
          size="small"
          variant="contained"
          onClick={onScans}
          disabled={jobRunning || !hasStore}
        >
          {t('LWC.desktop.database_window.run_scans')}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {t('LWC.desktop.database_window.run_scans_hint')}
        </Typography>
      </Stack>
      <Stack spacing={0.5}>
        <Button
          fullWidth
          size="small"
          variant="contained"
          color="secondary"
          onClick={onHarvest}
          disabled={jobRunning || !hasStore || !hasProject}
        >
          {t('LWC.desktop.database_window.harvest')}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {t('LWC.desktop.database_window.harvest_hint')}
        </Typography>
      </Stack>
    </Stack>
  );
}

function idsRemovedByMerge(finding: HygieneFinding, keepId: string): string[] {
  const related =
    finding.relatedEntityIds ??
    (finding.peer?.kind === 'entity'
      ? [finding.entityId, finding.peer.entityId]
      : [finding.entityId]);
  return related.filter((id) => id !== keepId);
}

export const DatabaseWindow = () => {
  const { t, i18n } = useTranslation();
  const { config, rootPath } = useAppState().project;
  const { notifyViaSnackbar } = useActions().ui;
  const syncToCentral = config?.syncToCentral === true;

  const [databaseView, setDatabaseView] = useState<DatabaseView>(
    syncToCentral || !rootPath ? 'central' : 'project',
  );
  const [entities, setEntities] = useState<EntitySummary[]>([]);
  const [activeStore, setActiveStore] = useState<EntityStore | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilterState] = useState<EntityKind>(() => readStoredKindFilter());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectionAnchorRef = useRef<string | null>(null);

  const [listColumns, setListColumns] = useState<DatabaseListColumnId[]>(() =>
    readStoredListColumns(readStoredKindFilter()),
  );
  const [sort, setSort] = useState<DatabaseListSort | null>(null);
  // Saved pane widths (the user's preference) vs. the widths actually drawn, which
  // fitPaneLayout shrinks to keep the centre readable in a narrow window.
  const [paneLayout, setPaneLayout] = useState<DatabasePaneLayout>(() => readStoredPaneLayout());
  const paneLayoutRef = useRef(paneLayout);
  paneLayoutRef.current = paneLayout;
  const layoutRef = useRef<HTMLDivElement>(null);
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const containerWidthRef = useRef(0);
  // Bumped only when a window resize changes the fitted widths, so resizing the
  // window does not re-render this component on every frame.
  const [, setFitTick] = useState(0);
  const fittedPanes = fitPaneLayout(paneLayout, containerWidthRef.current);
  const fittedPanesRef = useRef(fittedPanes);
  fittedPanesRef.current = fittedPanes;

  useLayoutEffect(() => {
    const node = layoutRef.current;
    if (!node) return;
    const measure = (width: number) => {
      containerWidthRef.current = Math.round(width);
      const next = fitPaneLayout(paneLayoutRef.current, containerWidthRef.current);
      const shown = fittedPanesRef.current;
      if (next.leftWidth !== shown.leftWidth || next.rightWidth !== shown.rightWidth) {
        setFitTick((tick) => tick + 1);
      }
    };
    measure(node.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) measure(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const setKindFilter = useCallback((kind: EntityKind) => {
    setKindFilterState(kind);
    writeStoredKindFilter(kind);
    setListColumns(readStoredListColumns(kind));
    setSort(null);
  }, []);
  const [subtypeFilter, setSubtypeFilter] = useState<string>('');
  const thingTypeOptions = readPersistedAuthoritySettings()?.customThingTypes ?? [];
  useEffect(() => {
    if (kindFilter !== 'thing') setSubtypeFilter('');
  }, [kindFilter]);

  const [mainPane, setMainPane] = useState<MainPane>('detail');
  const [geoMapPin, setGeoMapPin] = useState<MapPin | null>(null);
  const [originGroupsOpen, setOriginGroupsOpen] = useState(false);
  const [findings, setFindings] = useState<HygieneFinding[]>([]);
  const [curationPreview, setCurationPreview] = useState<
    | { kind: 'backfill'; lines: CurationPreviewLine[]; operations: BackfillOperation[] }
    | {
        kind: 'autoClean';
        lines: CurationPreviewLine[];
        findings: HygieneFinding[];
        rows: AutoCleanPreviewItem[];
      }
    | null
  >(null);
  const [previewExcluded, setPreviewExcluded] = useState<ReadonlySet<string>>(() => new Set());
  const [findingIndex, setFindingIndex] = useState(0);
  const [projectLang, setProjectLang] = useState<string | null>(null);
  const [translationLanguages, setTranslationLanguages] = useState<string[]>([]);
  const [mergeKeepId, setMergeKeepId] = useState<string | null>(null);
  const [reloadBusy, setReloadBusy] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const pendingAppliesRef = useRef<PendingApply[]>([]);

  const { jobRunning, beginJob, updateJob, endJob, cancelJob } = useBackgroundJob();

  useEffect(() => {
    if (syncToCentral) setDatabaseView('central');
  }, [syncToCentral]);

  useEffect(() => {
    void (async () => {
      const globals = window as Window & {
        __leafWriterProject?: { getProjectSourceLanguage?: () => Promise<string | null> };
      };
      setProjectLang((await globals.__leafWriterProject?.getProjectSourceLanguage?.()) ?? null);
    })();
  }, []);

  // Project translation languages — widens the Wikidata backfill's title-label fetch
  // beyond en + the desktop UI language, same source as the entity editor's nudge chips.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const bundle = getActiveProjectBundle();
      if (!bundle) {
        if (!cancelled) setTranslationLanguages([]);
        return;
      }
      const settings = await readTranslationSettings(bundle);
      if (cancelled) return;
      setTranslationLanguages((settings?.languages ?? []).map((lang) => lang.code));
    })();
    return () => {
      cancelled = true;
    };
  }, [rootPath]);

  const reload = useCallback(async () => {
    const controller = beginJob('Reloading entities');
    setReloadBusy(true);
    setLoadError(null);
    try {
      const result = await loadDatabaseWindowEntities(databaseView, syncToCentral);
      if (controller.signal.aborted) return;
      setEntities(result.entities);
      setActiveStore(result.activeStore);
      setLoadError(result.error);
    } catch (error) {
      if (!controller.signal.aborted) {
        setLoadError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      setReloadBusy(false);
      endJob();
    }
  }, [beginJob, databaseView, endJob, syncToCentral]);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload on view change only
  }, [databaseView, syncToCentral]);

  useEffect(() => {
    // Fired by the Electron menu bridge when the user presses F5.
    const handleRefresh = () => {
      if (jobRunning) return;
      void reload();
    };
    window.addEventListener('desktop:refresh', handleRefresh);
    return () => window.removeEventListener('desktop:refresh', handleRefresh);
  }, [jobRunning, reload]);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onEntityDatabaseChanged?.(() => {
      void reload();
    });
    return () => unsubscribe?.();
  }, [reload]);

  const entityById = useMemo(() => {
    const map = new Map<string, EntitySummary>();
    for (const entity of entities) map.set(entity.id, entity);
    return map;
  }, [entities]);

  // Keep the detail pane on an entity in the active Type filter (last opened, else first).
  // Depends on entities/kindFilter only so an intentional empty selection can stick.
  useEffect(() => {
    if (entities.length === 0) {
      setSelectedId(null);
      setSelectedIds([]);
      selectionAnchorRef.current = null;
      return;
    }
    setSelectedId((prev) => {
      const current = prev ? entityById.get(prev) : undefined;
      if (current && current.kind === kindFilter) return prev;
      const next = pickDefaultEntityId(entities, kindFilter);
      setSelectedIds(next ? [next] : []);
      selectionAnchorRef.current = next;
      return next;
    });
  }, [entities, entityById, kindFilter]);

  // Kind/subtype filter, then sort, then search. Search only filters (which
  // keeps order), so typing in the search box never re-sorts the list.
  const kindList = useMemo(() => {
    const list = entities.filter((entity) => entity.kind === kindFilter);
    if (kindFilter === 'thing' && subtypeFilter) {
      return list.filter((entity) => entity.subtype === subtypeFilter);
    }
    return list;
  }, [entities, kindFilter, subtypeFilter]);

  const sortedKindList = useMemo(
    () => (sort ? sortEntities(kindList, sort.column, sort.direction) : kindList),
    [kindList, sort],
  );

  const displayed = useMemo(() => {
    const list = sortedKindList;
    const trimmed = search.trim();
    if (!trimmed) return list;
    const foldedQuery = foldForSearch(trimmed);
    if (foldedQuery) {
      const folded = list.filter((entity) =>
        [...entity.names, entity.romanized ?? '', entity.projectKey ?? '', entity.id].some(
          (value) => foldForSearch(value).includes(foldedQuery),
        ),
      );
      if (folded.length > 0) return folded;
    }
    try {
      const regex = new RegExp(trimmed, 'iu');
      return list.filter(
        (entity) =>
          entity.names.some((name) => regex.test(name)) ||
          (entity.romanized && regex.test(entity.romanized)) ||
          (entity.projectKey && regex.test(entity.projectKey)) ||
          regex.test(entity.id),
      );
    } catch {
      // Invalid regex: nothing matched as plain text either, so show no rows,
      // unless the query folded away to nothing (then show the kind list).
      return foldedQuery ? [] : list;
    }
  }, [sortedKindList, search]);

  // A field save patches one row instead of replacing `entities`, which would
  // rebuild the id map and re-filter, re-sort, and re-search the whole list
  // (about 100 ms at 50k entities) on every save. Patches are folded into the
  // list once, when the selection moves or editing ends.
  const [rowPatches, setRowPatches] = useState<ReadonlyMap<string, EntitySummary>>(NO_ROW_PATCHES);
  const rowPatchesRef = useRef(rowPatches);
  rowPatchesRef.current = rowPatches;
  useEffect(() => {
    // A new or folded list already holds every patched row.
    setRowPatches(NO_ROW_PATCHES);
  }, [entities]);
  const foldRowPatches = useCallback(() => {
    const patches = rowPatchesRef.current;
    if (patches.size === 0) return;
    setEntities((previous) => previous.map((entity) => patches.get(entity.id) ?? entity));
  }, []);

  const recordsOfKind = useCallback(
    (kind: 'office' | 'org' | 'place') =>
      entities
        .filter((entity) => entity.kind === kind)
        .map((entity) => ({
          id: entity.id,
          name: entity.names[0] ?? entity.id,
          description: entity.description,
        })),
    [entities],
  );
  const offices = useMemo(() => recordsOfKind('office'), [recordsOfKind]);
  const organisations = useMemo(() => recordsOfKind('org'), [recordsOfKind]);
  const places = useMemo(() => recordsOfKind('place'), [recordsOfKind]);
  /** Records a value on the card can link to and open. */
  const linkedIds = useMemo(
    () => new Set([...offices, ...organisations, ...places].map((record) => record.id)),
    [offices, organisations, places],
  );

  const selectedEntity = selectedId
    ? (rowPatches.get(selectedId) ?? entityById.get(selectedId) ?? null)
    : null;
  const [editing, setEditing] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [editResetToken, setEditResetToken] = useState(0);
  const undoRef = useRef<FieldUndo | null>(null);
  const windowRef = useRef<HTMLDivElement>(null);

  const refreshEntityRow = useCallback(
    async (entityId: string) => {
      if (!activeStore) return;
      const raw = await activeStore.sqliteEntitySummary(entityId);
      if (!raw) return;
      const refreshed = entitySummaryFromSqlite(
        raw as Parameters<typeof entitySummaryFromSqlite>[0],
      );
      const listed = rowPatchesRef.current.get(entityId) ?? entityById.get(entityId);
      if (!listed) return;
      setRowPatches((previous) =>
        new Map(previous).set(entityId, {
          ...refreshed,
          projectKey: listed.projectKey,
          centralKey: listed.centralKey,
        }),
      );
    },
    [activeStore, entityById],
  );

  /** Add a record made from a field to the list without reloading every record. */
  const addEntityToList = useCallback(
    async (entityId: string) => {
      if (!activeStore) return;
      const raw = await activeStore.sqliteEntitySummary(entityId);
      if (!raw) return;
      const added = entitySummaryFromSqlite(raw as Parameters<typeof entitySummaryFromSqlite>[0]);
      // A new list drops the row patches, so fold them in first.
      setEntities((previous) => [
        ...previous
          .filter((entity) => entity.id !== added.id)
          .map((entity) => rowPatchesRef.current.get(entity.id) ?? entity),
        added,
      ]);
    },
    [activeStore],
  );

  const [reviewBusy, setReviewBusy] = useState(false);

  /**
   * Accept, reject, or restore one imported value on the selected record,
   * with the same store calls as the sidebar's database panel, then refresh
   * that one row.
   */
  const reviewValue = useCallback(
    (action: ReviewAction, row: ReviewRow) => {
      const entityId = selectedId;
      if (!activeStore || !entityId || reviewBusy) return;
      const store = activeStore;
      setReviewBusy(true);
      setSaveStatus('saving');
      setSaveMessage(null);
      void (async () => {
        try {
          for (const key of row.keys) {
            if (action === 'reject') await store.sqliteRejectAssertion(entityId, key);
            else if (action === 'restore') await store.sqliteRestoreAssertion(entityId, key);
            else if (row.acceptMode === 'date')
              await store.sqliteAcceptDateAssertion(entityId, key);
            else if (row.acceptMode === 'geo') await store.sqliteAcceptGeoAssertion(entityId, key);
            else if (row.acceptMode === 'description')
              await store.sqliteAcceptDescriptionAssertion(entityId, key);
            else if (row.acceptMode === 'adminLevel')
              await store.sqliteAcceptAdminLevelAssertion(entityId, key);
            else await store.sqliteValidateAssertion(entityId, key);
            // A date, coordinate, description, or level replaces the shown value: accept one.
            if (action === 'accept' && row.acceptMode !== 'assertion') break;
          }
          await refreshEntityRow(entityId);
          setSaveStatus('saved');
        } catch (error) {
          setSaveStatus('error');
          setSaveMessage(error instanceof Error ? error.message : String(error));
        } finally {
          setReviewBusy(false);
        }
      })();
    },
    [activeStore, refreshEntityRow, reviewBusy, selectedId],
  );

  const reportSaveStatus = useCallback(
    (status: 'idle' | 'saving' | 'saved' | 'error', message?: string) => {
      setSaveStatus(status);
      setSaveMessage(message ?? null);
    },
    [],
  );

  const rememberUndo = useCallback((slot: FieldUndo) => {
    undoRef.current = slot;
  }, []);

  useEffect(() => {
    setSaveStatus('idle');
    setSaveMessage(null);
    // Undo belongs to the record it was saved on.
    undoRef.current = null;
    foldRowPatches();
  }, [selectedEntity?.id, foldRowPatches]);

  useEffect(() => {
    if (!editing) foldRowPatches();
  }, [editing, foldRowPatches]);

  // Stable while the selection is unchanged, so the memoized reading card does
  // not re-render on unrelated window updates (each search keystroke, for one).
  const openSelectedOnMap = useMemo(() => {
    const location = selectedEntity?.kind === 'place' ? selectedEntity.location : null;
    if (!selectedEntity || !location) return undefined;
    return () =>
      setGeoMapPin({
        id: selectedEntity.id,
        label: 'A',
        color: '#d32f2f',
        lat: location.lat,
        lon: location.lon,
        sources: location.source ? [location.source] : [],
        description: selectedEntity.names[0] ?? selectedEntity.id,
        memberIds: [selectedEntity.id],
      });
  }, [selectedEntity]);
  const currentFinding = findings[findingIndex] ?? null;

  // Comparison-card model for the Issues pane only; the record view uses
  // EntityReadingCard, so nothing is built for it on each selection.
  const leftCard = useMemo(() => {
    if (mainPane !== 'issues') return null;
    if (currentFinding) {
      const entity = entityById.get(currentFinding.entityId);
      if (!entity) return null;
      return entityToCompareCard(entity, {
        title: syncToCentral || databaseView === 'central' ? 'Central' : 'Project',
        highlightFields: highlightForFinding(currentFinding),
      });
    }
    if (selectedEntity) {
      return entityToCompareCard(selectedEntity, {
        title: syncToCentral || databaseView === 'central' ? 'Central' : 'Project',
      });
    }
    return null;
  }, [currentFinding, databaseView, entityById, mainPane, selectedEntity, syncToCentral]);

  const rightCard = useMemo(() => {
    if (mainPane !== 'issues' || !currentFinding) return null;
    if (currentFinding.kind === 'harvestWrapper') {
      const entity = entityById.get(currentFinding.entityId);
      return harvestProposalToCompareCard(currentFinding, entity?.names[0]);
    }
    if (currentFinding.peer?.kind === 'authority') {
      return authorityPeerToCompareCard(currentFinding.peer);
    }
    if (currentFinding.proposal.action === 'merge' || currentFinding.peer?.kind === 'entity') {
      const peerId =
        currentFinding.peer?.kind === 'entity'
          ? currentFinding.peer.entityId
          : currentFinding.relatedEntityIds?.find((id) => id !== currentFinding.entityId);
      const peer = peerId ? entityById.get(peerId) : null;
      if (!peer) return null;
      return entityToCompareCard(peer, { title: 'Compare' });
    }
    // Proposed fix preview as a synthetic right card for single-entity fixes
    const entity = entityById.get(currentFinding.entityId);
    if (!entity) return null;
    const proposed = { ...entity };
    const p = currentFinding.proposal;
    if (p.action === 'setRomanized') proposed.romanized = p.text;
    if (p.action === 'renamePrimary') proposed.names = [p.text, ...entity.names.slice(1)];
    if (p.action === 'setDescription') proposed.description = p.text;
    if (p.action === 'setFamilyGiven') {
      proposed.familyName = p.familyName;
      proposed.givenName = p.givenName;
      if (p.romanizedName) proposed.romanized = p.romanizedName;
    }
    if (p.action === 'stripAltName') {
      proposed.nameEntries = entity.nameEntries.map((entry) =>
        entry.text === p.fromText ? { ...entry, text: p.toText } : entry,
      );
    }
    return entityToCompareCard(proposed, {
      title: 'Proposed',
      highlightFields: highlightForFinding(currentFinding),
    });
  }, [currentFinding, entityById, mainPane]);

  const runScans = useCallback(async () => {
    if (!activeStore || jobRunning) return;
    // Starting a new scan abandons unsaved accepts from the previous review.
    pendingAppliesRef.current = [];
    setPendingCount(0);
    // Phases: name hygiene → near-dupes → authority dupes → pack index → pack match
    const controller = beginJob('Scanning entities', 6);
    try {
      updateJob({ done: 0, detail: 'Name hygiene…' });
      await yieldToUi();
      // Mechanical rules (姓+字 strip, orphan short parse, joinable pinyin,
      // dedupe, untyped) run via Auto-clean — not this review queue.
      const nameHygiene: HygieneFinding[] = [
        ...scanMissingFamilyOrGiven(entities, projectLang),
        ...scanBadPrimary(entities),
        ...scanEmptyDescription(entities),
      ];
      if (controller.signal.aborted) return;

      updateJob({ done: 1, detail: 'Near-duplicates…' });
      await yieldToUi();
      const nearDupes = scanNearDuplicates(entities);
      if (controller.signal.aborted) return;
      const deterministic = [...nameHygiene, ...nearDupes];

      let authorityDupes: HygieneFinding[] = [];
      try {
        updateJob({ done: 2, detail: 'Authority duplicates…' });
        await yieldToUi();
        const groups = await activeStore.sqliteAuthorityDuplicates();
        if (controller.signal.aborted) return;
        authorityDupes = findingsFromAuthorityDuplicates(
          (groups ?? []) as { type: string; value: string; entityIds: string[] }[],
        );
      } catch {
        // optional
      }

      const readPack = window.electronAPI?.authorityPackRead;
      const preferredByEntity = new Map<string, string[]>();
      const unlinkedInputs: {
        entity: EntitySummary;
        peers: Extract<HygienePeer, { kind: 'authority' }>[];
      }[] = [];
      const emptyDescEnriched: HygieneFinding[] = [];

      if (readPack) {
        updateJob({ done: 3, detail: 'Loading authority packs…' });
        await yieldToUi();
        const personPacks = AUTHORITY_PACKS.filter(
          (pack) => pack.id === 'cbdb-persons' || pack.id === 'dila-persons',
        );
        const packContents = await Promise.all(
          personPacks.map(async (pack) => {
            try {
              const content = await readPack(pack.id);
              const source = pack.id.startsWith('cbdb')
                ? 'cbdb'
                : pack.id.startsWith('dila')
                  ? 'dila'
                  : null;
              return source && content ? { source, content } : null;
            } catch {
              return null;
            }
          }),
        );
        if (controller.signal.aborted) return;
        const usable = packContents.filter(Boolean) as {
          source: 'cbdb' | 'dila';
          content: string | string[];
        }[];

        updateJob({ done: 4, detail: 'Indexing packs…' });
        await yieldToUi();
        const packIndex = await buildPersonPackLookupIndex(usable, {
          yieldEvery: 8_000,
          yieldFn: yieldCpu,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        const people = entities.filter((entity) => entity.kind === 'person');
        const emptyById = new Map(
          deterministic
            .filter((f) => f.kind === 'emptyDescription')
            .map((f) => [f.entityId, f] as const),
        );

        // Preferred alt names for rejected-name scan — no pack I/O needed.
        for (const entity of people) {
          if (!hasCbdbOrDila(entity)) continue;
          const preferred: string[] = [];
          for (const entry of entity.nameEntries) {
            if (entry.type === 'courtesy' || entry.type === 'art' || entry.type === 'dharma') {
              preferred.push(entry.text);
            }
          }
          if (entity.givenName) preferred.push(entity.givenName);
          if (preferred.length) preferredByEntity.set(entity.id, preferred);
        }

        // Empty-description enrichment: only entities already flagged.
        for (const [entityId, emptyFinding] of emptyById) {
          const entity = entityById.get(entityId);
          if (!entity || entity.description?.trim()) continue;
          let description: string | undefined;
          for (const auth of entity.authorities) {
            description = descriptionFromPackIndex(packIndex, auth.type, auth.value);
            if (description) break;
          }
          if (description) {
            emptyDescEnriched.push({
              ...emptyFinding,
              peer: undefined,
              evidence: 'Empty description; authority text available',
              proposal: { action: 'setDescription', text: description },
            });
          }
        }

        // Pack matching: only unlinked people (the expensive-looking counter).
        const unlinkedPeople = people.filter((entity) => !hasCbdbOrDila(entity));
        updateJob({
          total: Math.max(unlinkedPeople.length, 1),
          done: 0,
          detail: 'Matching packs…',
        });
        await yieldToUi();

        let lastPaint = 0;
        for (let index = 0; index < unlinkedPeople.length; index += 1) {
          if (controller.signal.aborted) return;
          const entity = unlinkedPeople[index]!;
          const now = performance.now();
          if (now - lastPaint >= 250) {
            lastPaint = now;
            updateJob({
              done: index,
              detail: entity.names[0] ?? entity.id,
            });
            await yieldToUi();
          } else if (index > 0 && index % 500 === 0) {
            await yieldCpu();
          }

          const queryNames: string[] = [];
          const seenNames = new Set<string>();
          for (const name of entity.names) {
            if (!/\p{Script=Han}/u.test(name)) continue;
            const key = name.normalize('NFC').trim();
            if (!key || seenNames.has(key)) continue;
            seenNames.add(key);
            queryNames.push(key);
            if (queryNames.length >= 3) break;
          }
          if (queryNames.length === 0) continue;
          const peers = lookupPackPeers(packIndex, queryNames).filter((peer) =>
            corroboratePackPeer(entity, peer),
          );
          if (peers.length > 0) unlinkedInputs.push({ entity, peers });
        }
        updateJob({ done: unlinkedPeople.length, detail: 'Finishing…' });
      } else {
        // Still collect preferred names when packs are unavailable.
        for (const entity of entities) {
          if (entity.kind !== 'person' || !hasCbdbOrDila(entity)) continue;
          const preferred: string[] = [];
          for (const entry of entity.nameEntries) {
            if (entry.type === 'courtesy' || entry.type === 'art' || entry.type === 'dharma') {
              preferred.push(entry.text);
            }
          }
          if (entity.givenName) preferred.push(entity.givenName);
          if (preferred.length) preferredByEntity.set(entity.id, preferred);
        }
        updateJob({ done: 5, detail: 'Finishing…' });
      }

      if (controller.signal.aborted) return;
      const rejected = scanRejectedBlockingGoodName(entities, preferredByEntity);
      const unlinked = scanUnlinkedAuthorityHits(unlinkedInputs);

      const withoutEmpty = deterministic.filter((f) => f.kind !== 'emptyDescription');
      const next = [
        ...authorityDupes,
        ...withoutEmpty,
        ...emptyDescEnriched,
        ...rejected,
        ...unlinked,
      ];
      startTransition(() => {
        setFindings(next);
        setFindingIndex(0);
        setMainPane('issues');
        if (next[0]?.proposal.action === 'merge') {
          setMergeKeepId(next[0].proposal.keepId);
        }
      });
      notifyViaSnackbar({
        message: t('LWC.desktop.database_window.scan_found_issues', { count: next.length }),
        options: { variant: next.length ? 'info' : 'success' },
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        notifyViaSnackbar({
          message: error instanceof Error ? error.message : String(error),
          options: { variant: 'error' },
        });
      }
    } finally {
      endJob();
    }
  }, [
    activeStore,
    beginJob,
    endJob,
    entities,
    entityById,
    jobRunning,
    notifyViaSnackbar,
    projectLang,
    t,
    updateJob,
  ]);

  const runHarvest = useCallback(async () => {
    if (!activeStore || !rootPath || jobRunning) {
      if (!rootPath) {
        notifyViaSnackbar({
          message: t('LWC.desktop.database_window.harvest_needs_project'),
          options: { variant: 'warning' },
        });
      }
      return;
    }
    const listFiles = window.electronAPI?.listProjectXmlFiles;
    const readFile = window.electronAPI?.readFile;
    if (!listFiles || !readFile) {
      notifyViaSnackbar({
        message: t('LWC.desktop.database_window.harvest_apis_unavailable'),
        options: { variant: 'error' },
      });
      return;
    }
    const controller = beginJob('Harvesting wrappers');
    try {
      updateJob({ detail: 'Listing project files…' });
      await yieldToUi();
      const files = await listFiles(rootPath);
      if (controller.signal.aborted) return;
      updateJob({ total: Math.max(files.length, 1), done: 0 });
      const wrappers = [];
      for (let index = 0; index < files.length; index += 1) {
        if (controller.signal.aborted) return;
        const file = files[index]!;
        updateJob({ done: index, detail: file.name });
        if (index % 5 === 0) await yieldToUi();
        try {
          const xml = await readFile(file.path);
          const doc = new DOMParser().parseFromString(xml, 'application/xml');
          if (doc.getElementsByTagName('parsererror').length > 0) continue;
          const relative = file.path.startsWith(rootPath)
            ? file.path.slice(rootPath.length).replace(/^[/\\]/, '')
            : file.name;
          const documentKey = relative.replace(/\\/g, '/');
          wrappers.push(
            ...collectHarvestedWrappers(doc, documentKey, (wrapper, key) =>
              extractRegisteredEntityData({ wrapper, documentKey: key }),
            ),
          );
        } catch {
          // skip unreadable / unparseable files
        }
      }
      if (controller.signal.aborted) return;
      updateJob({ done: files.length, detail: 'Building review queue…' });
      await yieldToUi();
      const next = findingsFromHarvest(wrappers, entityById);
      startTransition(() => {
        setFindings(next);
        setFindingIndex(0);
        setMainPane('issues');
      });
      notifyViaSnackbar({
        message: t('LWC.desktop.database_window.harvest_found_wrappers', { count: next.length }),
        options: { variant: next.length ? 'info' : 'success' },
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        notifyViaSnackbar({
          message: error instanceof Error ? error.message : String(error),
          options: { variant: 'error' },
        });
      }
    } finally {
      endJob();
    }
  }, [
    activeStore,
    beginJob,
    endJob,
    entityById,
    jobRunning,
    notifyViaSnackbar,
    rootPath,
    t,
    updateJob,
  ]);

  const acceptFinding = useCallback(() => {
    if (!currentFinding) return;
    const keepId =
      currentFinding.proposal.action === 'merge'
        ? (mergeKeepId ?? currentFinding.proposal.keepId)
        : undefined;
    pendingAppliesRef.current.push({ finding: currentFinding, keepId });
    setPendingCount(pendingAppliesRef.current.length);

    // Optimistic local update for the review cards (DB write waits for Save).
    if (
      currentFinding.proposal.action !== 'merge' &&
      currentFinding.proposal.action !== 'markDuplicateIntentional' &&
      currentFinding.proposal.action !== 'ingestHarvest'
    ) {
      setEntities((prev) =>
        prev.map((entity) =>
          entity.id === currentFinding.entityId
            ? applyFindingLocally(entity, currentFinding)
            : entity,
        ),
      );
    }

    const dropIds =
      currentFinding.proposal.action === 'merge' && keepId
        ? new Set(idsRemovedByMerge(currentFinding, keepId))
        : null;

    setFindings((prev) => {
      const withoutCurrent = prev.filter((_, i) => i !== findingIndex);
      if (!dropIds || dropIds.size === 0) return withoutCurrent;
      return withoutCurrent.filter((finding) => {
        if (dropIds.has(finding.entityId)) return false;
        if (finding.relatedEntityIds?.some((id) => dropIds.has(id))) return false;
        if (finding.peer?.kind === 'entity' && dropIds.has(finding.peer.entityId)) return false;
        return true;
      });
    });
    setFindingIndex((i) => Math.max(0, Math.min(i, findings.length - 2)));
  }, [currentFinding, findingIndex, findings.length, mergeKeepId]);

  const bulkAcceptCounts = useMemo(() => {
    const counts = new Map<HygieneFinding['kind'], number>();
    for (const finding of findings) {
      if (!BULK_ACCEPT_KINDS.has(finding.kind)) continue;
      counts.set(finding.kind, (counts.get(finding.kind) ?? 0) + 1);
    }
    return [...counts.entries()].filter(([, count]) => count > 0);
  }, [findings]);

  const acceptAllOfKind = useCallback(
    (kind: HygieneFinding['kind']) => {
      if (!BULK_ACCEPT_KINDS.has(kind)) return;
      const batch = findings.filter((finding) => finding.kind === kind);
      if (batch.length === 0) return;

      for (const finding of batch) {
        pendingAppliesRef.current.push({ finding });
      }
      setPendingCount(pendingAppliesRef.current.length);

      const byEntity = new Map<string, HygieneFinding[]>();
      for (const finding of batch) {
        const list = byEntity.get(finding.entityId);
        if (list) list.push(finding);
        else byEntity.set(finding.entityId, [finding]);
      }
      setEntities((prev) =>
        prev.map((entity) => {
          const fixes = byEntity.get(entity.id);
          if (!fixes) return entity;
          return fixes.reduce((next, finding) => applyFindingLocally(next, finding), entity);
        }),
      );

      startTransition(() => {
        setFindings((prev) => prev.filter((finding) => finding.kind !== kind));
        setFindingIndex(0);
      });
      notifyViaSnackbar({
        message: t('LWC.desktop.database_window.queued_fixes', {
          count: batch.length,
          kind: findingKindLabel(kind),
        }),
        options: { variant: 'success' },
      });
    },
    [findings, notifyViaSnackbar, t],
  );

  const skipFinding = useCallback(() => {
    setFindings((prev) => prev.filter((_, i) => i !== findingIndex));
    setFindingIndex((i) => Math.max(0, Math.min(i, findings.length - 2)));
  }, [findingIndex, findings.length]);

  const markIntentional = useCallback(() => {
    if (!currentFinding?.relatedEntityIds) return;
    pendingAppliesRef.current.push({
      finding: {
        ...currentFinding,
        proposal: {
          action: 'markDuplicateIntentional',
          entityIds: currentFinding.relatedEntityIds,
        },
      },
    });
    setPendingCount(pendingAppliesRef.current.length);
    skipFinding();
  }, [currentFinding, skipFinding]);

  const flushPendingApplies = useCallback(async () => {
    if (!activeStore) return 0;
    const queued = pendingAppliesRef.current;
    if (queued.length === 0) return 0;
    const controller = beginJob('Saving accepted fixes', queued.length);
    let saved = 0;
    try {
      for (let index = 0; index < queued.length; index += 1) {
        if (controller.signal.aborted) break;
        const item = queued[index]!;
        updateJob({
          done: index,
          detail: item.finding.evidence.slice(0, 80),
        });
        if (index % 25 === 0) await yieldToUi();
        await applyHygieneFinding(activeStore, item.finding, { keepId: item.keepId });
        saved += 1;
      }
    } finally {
      pendingAppliesRef.current = queued.slice(saved);
      setPendingCount(pendingAppliesRef.current.length);
      endJob();
    }
    return saved;
  }, [activeStore, beginJob, endJob, updateJob]);

  const saveAndExitReview = useCallback(async () => {
    setApplyBusy(true);
    try {
      const saved = await flushPendingApplies();
      setFindings([]);
      setFindingIndex(0);
      setMainPane('detail');
      if (saved > 0) {
        notifyViaSnackbar({
          message: t('LWC.desktop.database_window.saved_fixes', { count: saved }),
          options: { variant: 'success' },
        });
        await reload();
      }
    } catch (error) {
      notifyViaSnackbar({
        message: error instanceof Error ? error.message : String(error),
        options: { variant: 'error' },
      });
    } finally {
      setApplyBusy(false);
    }
  }, [flushPendingApplies, notifyViaSnackbar, reload, t]);

  const leaveReview = useCallback(() => {
    const abandoned = pendingAppliesRef.current.length;
    pendingAppliesRef.current = [];
    setPendingCount(0);
    setFindings([]);
    setFindingIndex(0);
    setMainPane('detail');
    if (abandoned > 0) {
      notifyViaSnackbar({
        message: t('LWC.desktop.database_window.left_review_discarded', { count: abandoned }),
        options: { variant: 'warning' },
      });
    }
  }, [notifyViaSnackbar, t]);

  /** A record's name for a preview line, from the id map (never a scan of the whole list). */
  const entityLabel = useCallback(
    (entityId: string) => entityById.get(entityId)?.names[0] ?? entityId,
    [entityById],
  );
  const entityLang = useCallback(
    (entityId: string) =>
      entityById.get(entityId)?.nameEntries.find((entry) => entry.type === 'primary')?.lang ?? null,
    [entityById],
  );

  const openCurationPreview = useCallback((preview: NonNullable<typeof curationPreview>) => {
    setPreviewExcluded(new Set());
    setCurationPreview(preview);
  }, []);

  const togglePreviewLine = useCallback((id: string) => {
    setPreviewExcluded((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const runBackfill = useCallback(async () => {
    if (!activeStore || jobRunning || selectedIds.length === 0) return;
    const controller = beginJob(
      t('LWC.desktop.database_window.job_backfilling_selected', { count: selectedIds.length }),
    );
    try {
      const readPack = window.electronAPI?.authorityPackRead;
      if (!readPack) throw new Error(t('LWC.desktop.database_window.authority_packs_unavailable'));
      updateJob({ detail: t('LWC.desktop.database_window.job_reading_entity') });
      await yieldToUi();
      if (controller.signal.aborted) return;
      updateJob({ detail: t('LWC.desktop.database_window.job_reading_packs') });
      const result = await backfillEntitiesSqlite(activeStore, {
        entityIds: selectedIds,
        // Person enrichment uses id lookup in main (full CBDB pack hangs the UI).
        // Keep readPackFile for smaller office-name attach scans when needed.
        readPackFile: readPack,
        lookupPackRowsByIds: packRowsByIdsReader(),
        projectLang,
        desktopLanguage: i18n.language,
        translationLanguages,
        signal: controller.signal,
        expandWikidataWorks: false,
        lookupAuthorityRef: window.electronAPI?.authorityRefLookup,
        collect: true,
        yieldFn: yieldToUi,
        onProgress: (progress) => {
          updateJob({
            done: progress.done,
            total: Math.max(progress.total, 1),
            detail: progress.entityLabel ?? undefined,
          });
        },
      });
      if (controller.signal.aborted) return;
      const operations = result.operations ?? [];
      const dateFormat = readingDateFormatFor(i18n.resolvedLanguage ?? i18n.language);
      const lines = describeBackfillOperations(operations).map((line): CurationPreviewLine => {
        const source = line.source
          ? t('LWC.desktop.database_window.preview_source_suffix', { source: line.source })
          : '';
        const value = line.years
          ? previewYears(line.years, dateFormat)
          : line.relatedIds
            ? joinReadingValues(line.relatedIds.map(entityLabel))
            : line.value;
        return {
          id: line.id,
          lang: entityLang(line.entityId),
          text: t('LWC.desktop.database_window.preview_line', {
            entity: line.field === 'create' ? line.value : entityLabel(line.entityId),
            field: t(`LWC.desktop.database_window.preview_field_${line.field}`),
            value,
            source,
          }),
        };
      });
      openCurationPreview({ kind: 'backfill', lines, operations });
    } catch (error) {
      if (!controller.signal.aborted) {
        notifyViaSnackbar({
          message: error instanceof Error ? error.message : String(error),
          options: { variant: 'error' },
        });
      }
    } finally {
      endJob();
    }
  }, [
    activeStore,
    beginJob,
    endJob,
    entityLabel,
    entityLang,
    i18n.language,
    i18n.resolvedLanguage,
    jobRunning,
    notifyViaSnackbar,
    openCurationPreview,
    projectLang,
    selectedIds,
    t,
    translationLanguages,
    updateJob,
  ]);

  const runAutoClean = useCallback(async () => {
    if (!activeStore || jobRunning) return;
    const controller = beginJob(t('LWC.desktop.database_window.job_auto_cleaning'));
    try {
      updateJob({ detail: t('LWC.desktop.database_window.job_reading_entity') });
      await yieldToUi();
      if (controller.signal.aborted) return;
      const findings = previewAutoCleanFindings(entities, projectLang);
      const rows = await activeStore.sqlitePreviewAutoCleanNames();
      if (controller.signal.aborted) return;
      const W = 'LWC.desktop.database_window';
      const findingLines = findings.map((finding, index): CurationPreviewLine => {
        const entity = entityLabel(finding.entityId);
        const proposal = finding.proposal;
        let text = finding.evidence;
        if (proposal.action === 'stripAltName') {
          text = t(`${W}.preview_strip_family`, {
            entity,
            type: t(`LWC.desktop.sidebar.database.name_types.${proposal.nameType}`),
            from: proposal.fromText,
            to: proposal.toText,
          });
        } else if (proposal.action === 'setFamilyGiven') {
          text = t(`${W}.preview_family_given`, {
            entity,
            family: proposal.familyName,
            given: proposal.givenName,
          });
        } else if (proposal.action === 'setRomanized') {
          text = t(`${W}.preview_join_romanization`, {
            entity,
            from: entityById.get(finding.entityId)?.romanized ?? '',
            to: proposal.text,
          });
        }
        return {
          id: `finding:${index}`,
          text,
          lang: entityLang(finding.entityId),
          group: t(`${W}.preview_kind_${proposal.action}`),
        };
      });
      const rowKey: Record<AutoCleanPreviewItem['action'], string> = {
        promoteRomanization: 'preview_promote',
        dropDuplicate: 'preview_drop_duplicate',
        dropNan: 'preview_drop_nan',
        dropInvalidFamilyGiven: 'preview_drop_invalid',
        dropUntyped: 'preview_drop_untyped',
        mergeDynasty: 'preview_merge_dynasty',
        mergeOrigin: 'preview_merge_origin',
        linkOffice: 'preview_link_office',
        linkNationality: 'preview_link_nationality',
        linkOrigin: 'preview_link_origin',
      };
      const rowLines = rows.map((row, index): CurationPreviewLine => ({
        id: `row:${index}`,
        group: t(`${W}.preview_kind_${row.action}`),
        lang: entityLang(row.entityId),
        text: t(
          `${W}.${row.create ? rowKey[row.action].replace('_link_', '_create_') : rowKey[row.action]}`,
          {
            count: row.count,
            entity: entityLabel(row.entityId),
            text: row.text,
          },
        ),
      }));
      openCurationPreview({
        kind: 'autoClean',
        lines: [...findingLines, ...rowLines],
        findings,
        rows,
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        notifyViaSnackbar({
          message: error instanceof Error ? error.message : String(error),
          options: { variant: 'error' },
        });
      }
    } finally {
      endJob();
    }
  }, [
    activeStore,
    beginJob,
    endJob,
    entities,
    entityById,
    entityLabel,
    entityLang,
    jobRunning,
    notifyViaSnackbar,
    openCurationPreview,
    projectLang,
    t,
    updateJob,
  ]);

  /** Write the ticked lines of the open preview, exactly as listed, then reload. */
  const applyCurationPreview = useCallback(async () => {
    if (!activeStore || !curationPreview || jobRunning) return;
    const preview = curationPreview;
    const excluded = previewExcluded;
    if (preview.lines.length - excluded.size <= 0) return;
    const controller = beginJob(
      preview.kind === 'backfill'
        ? t('LWC.desktop.database_window.job_backfilling_selected', { count: selectedIds.length })
        : t('LWC.desktop.database_window.job_auto_cleaning'),
    );
    try {
      let written = 0;
      if (preview.kind === 'backfill') {
        await applyBackfillOperations(
          activeStore,
          selectBackfillOperations(preview.operations, excluded),
        );
        written = preview.lines.length - excluded.size;
      } else {
        const findings = preview.findings.filter((_, index) => !excluded.has(`finding:${index}`));
        for (const [index, finding] of findings.entries()) {
          if (controller.signal.aborted) break;
          updateJob({ done: index, total: findings.length + 1 });
          try {
            await applyHygieneFinding(activeStore, finding);
            written += 1;
          } catch {
            // One finding that no longer applies does not stop the rest.
          }
        }
        const rows = preview.rows.filter((_, index) => !excluded.has(`row:${index}`));
        if (rows.length > 0 && !controller.signal.aborted) {
          written += await activeStore.sqliteApplyAutoCleanPreview(rows);
        }
      }
      notifyViaSnackbar({
        message: t('LWC.desktop.database_window.preview_applied', { count: written }),
        options: { variant: 'success' },
      });
      setCurationPreview(null);
      await reload();
    } catch (error) {
      notifyViaSnackbar({
        message: error instanceof Error ? error.message : String(error),
        options: { variant: 'error' },
      });
    } finally {
      endJob();
    }
  }, [
    activeStore,
    beginJob,
    curationPreview,
    endJob,
    jobRunning,
    notifyViaSnackbar,
    previewExcluded,
    reload,
    selectedIds.length,
    t,
    updateJob,
  ]);

  const setPreviewLines = useCallback((ids: string[], include: boolean) => {
    setPreviewExcluded((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (include) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }, []);

  const togglePreviewAll = useCallback(() => {
    setPreviewExcluded((previous) =>
      previous.size > 0 || !curationPreview
        ? new Set()
        : new Set(curationPreview.lines.map((line) => line.id)),
    );
  }, [curationPreview]);

  const closeCurationPreview = useCallback(() => setCurationPreview(null), []);

  const selectEntity = useCallback(
    (id: string, event?: React.MouseEvent) => {
      const additive = Boolean(event?.metaKey || event?.ctrlKey);
      const range = Boolean(event?.shiftKey);
      const selected = entityById.get(id);

      if (range && selectionAnchorRef.current) {
        const anchorIdx = displayed.findIndex((entity) => entity.id === selectionAnchorRef.current);
        const targetIdx = displayed.findIndex((entity) => entity.id === id);
        if (anchorIdx >= 0 && targetIdx >= 0) {
          const [lo, hi] = anchorIdx < targetIdx ? [anchorIdx, targetIdx] : [targetIdx, anchorIdx];
          const rangeIds = displayed.slice(lo, hi + 1).map((entity) => entity.id);
          setSelectedIds((prev) => (additive ? [...new Set([...prev, ...rangeIds])] : rangeIds));
          setSelectedId(id);
          if (selected) writeLastEntityId(selected.kind, id);
          setMainPane('detail');
          return;
        }
      }

      if (additive) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return [...next];
        });
      } else {
        setSelectedIds([id]);
      }
      setSelectedId(id);
      selectionAnchorRef.current = id;
      if (selected) writeLastEntityId(selected.kind, id);
      setMainPane('detail');
    },
    [entityById, displayed],
  );

  /** The record a link was followed from, offered as the way back. */
  const [followed, setFollowed] = useState<{ fromId: string; toId: string } | null>(null);
  const showEntity = useCallback(
    (entityId: string) => {
      const target = entityById.get(entityId);
      if (!target) return;
      setKindFilter(target.kind);
      selectEntity(entityId);
    },
    [entityById, selectEntity, setKindFilter],
  );
  const followLink = useCallback(
    (entityId: string) => {
      if (selectedId) setFollowed({ fromId: selectedId, toId: entityId });
      showEntity(entityId);
    },
    [selectedId, showEntity],
  );

  const selectAllFiltered = useCallback(() => {
    const ids = displayed.map((entity) => entity.id);
    setSelectedIds(ids);
    if (ids[0]) {
      setSelectedId(ids[0]);
      selectionAnchorRef.current = ids[0];
    }
  }, [displayed]);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setSelectedId(null);
    selectionAnchorRef.current = null;
  }, []);

  const moveSelection = useCallback(
    (delta: number) => {
      if (displayed.length === 0) return;
      const index = selectedId ? displayed.findIndex((entity) => entity.id === selectedId) : -1;
      const nextIndex = index < 0 ? (delta > 0 ? 0 : displayed.length - 1) : index + delta;
      const next = displayed[nextIndex];
      if (next) selectEntity(next.id);
    },
    [displayed, selectEntity, selectedId],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isImeKeyboardEvent(event)) return;
      const modified = event.metaKey || event.ctrlKey;
      if (!modified || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[role="listbox"], [role="menu"]')) return;

      if (key === 'e') {
        if (mainPane !== 'detail' || !selectedEntity || !activeStore) return;
        event.preventDefault();
        event.stopPropagation();
        if (target instanceof HTMLElement && windowRef.current?.contains(target)) target.blur();
        setEditing((current) => !current);
        return;
      }

      if (key === 'arrowup' || key === 'arrowdown') {
        // In the notes, the search box, or any other text outside the form,
        // Cmd/Ctrl+Up/Down keeps moving the caret to the start or end.
        const editable =
          target instanceof HTMLElement &&
          (target.isContentEditable || target.matches('input, textarea, select'));
        if (editable && !target.closest('[data-entity-field]')) return;
        event.preventDefault();
        event.stopPropagation();
        if (target instanceof HTMLElement && windowRef.current?.contains(target)) target.blur();
        moveSelection(key === 'arrowdown' ? 1 : -1);
        return;
      }

      if (key === 'z' && target?.closest('[data-entity-field]')) {
        // A field with unsaved typing keeps its own undo.
        if (target.closest('[data-dirty="true"]')) return;
        const slot = undoRef.current;
        if (!slot || slot.entityId !== selectedEntity?.id) return;
        event.preventDefault();
        event.stopPropagation();
        void (async () => {
          setSaveStatus('saving');
          setSaveMessage(null);
          try {
            undoRef.current = await applyFieldUndo(slot);
            await refreshEntityRow(slot.entityId);
            setEditResetToken((current) => current + 1);
            setSaveStatus('saved');
          } catch (error) {
            setSaveStatus('error');
            setSaveMessage(error instanceof Error ? error.message : String(error));
          }
        })();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [activeStore, mainPane, moveSelection, refreshEntityRow, selectedEntity]);

  useEffect(() => {
    if (currentFinding?.proposal.action === 'merge') {
      setMergeKeepId(currentFinding.proposal.keepId);
    } else {
      setMergeKeepId(null);
    }
  }, [currentFinding]);

  const listLoading = reloadBusy;

  const toggleColumn = useCallback(
    (column: DatabaseListColumnId) => {
      const next = toggleListColumn(kindFilter, listColumns, column);
      setListColumns(next);
      writeStoredListColumns(kindFilter, next);
      setSort((prev) => (prev && !next.includes(prev.column) ? null : prev));
    },
    [kindFilter, listColumns],
  );

  const toggleSort = useCallback((column: DatabaseListColumnId) => {
    setSort((prev) => {
      if (prev?.column !== column) return { column, direction: 'asc' };
      return { column, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
    });
  }, []);

  const setNotesCollapsed = useCallback((notesCollapsed: boolean) => {
    const next = { ...paneLayoutRef.current, notesCollapsed };
    paneLayoutRef.current = next;
    setPaneLayout(next);
    writeStoredPaneLayout(next);
  }, []);

  /** Save one pane's new width (already clamped) to state and storage. */
  const commitPaneWidth = useCallback((edge: 'left' | 'right', width: number) => {
    const next =
      edge === 'left'
        ? { ...paneLayoutRef.current, leftWidth: width }
        : { ...paneLayoutRef.current, rightWidth: width };
    paneLayoutRef.current = next;
    setPaneLayout(next);
    writeStoredPaneLayout(next);
  }, []);

  /**
   * Drag a divider. While dragging, only the pane element's width is written
   * (once per animation frame), so React does not re-render the window on every
   * pointer move. State and storage are updated once, on release.
   */
  const beginPaneDrag = useCallback(
    (edge: 'left' | 'right', event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const handle = event.currentTarget;
      const pane = edge === 'left' ? leftPaneRef.current : rightPaneRef.current;
      if (!pane) return;
      const startX = event.clientX;
      const fitted = fittedPanesRef.current;
      const startWidth = edge === 'left' ? fitted.leftWidth : fitted.rightWidth;
      const { min, max } = paneBounds(
        edge,
        fitted,
        containerWidthRef.current,
        paneLayoutRef.current.notesCollapsed,
      );
      handle.setPointerCapture(event.pointerId);

      let width = startWidth;
      let frame = 0;
      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        width = clampPane(edge === 'left' ? startWidth + dx : startWidth - dx, min, max);
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          pane.style.width = `${width}px`;
        });
      };

      const end = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
        if (frame) cancelAnimationFrame(frame);
        pane.style.width = `${width}px`;
        if (width !== startWidth) commitPaneWidth(edge, width);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    },
    [commitPaneWidth],
  );

  /** Keyboard resize from a focused divider. */
  const resizePane = useCallback(
    (edge: 'left' | 'right', delta: number) => {
      const fitted = fittedPanesRef.current;
      const current = edge === 'left' ? fitted.leftWidth : fitted.rightWidth;
      const { min, max } = paneBounds(
        edge,
        fitted,
        containerWidthRef.current,
        paneLayoutRef.current.notesCollapsed,
      );
      const width = clampPane(current + delta, min, max);
      if (width !== current) commitPaneWidth(edge, width);
    },
    [commitPaneWidth],
  );

  const leftPaneBounds = paneBounds(
    'left',
    fittedPanes,
    containerWidthRef.current,
    paneLayout.notesCollapsed,
  );
  const rightPaneBounds = paneBounds(
    'right',
    fittedPanes,
    containerWidthRef.current,
    paneLayout.notesCollapsed,
  );

  // The notes editor reads SQLite and parses XML for each entity. Follow the
  // selection only once it settles, so clicking or arrowing through the list
  // does not load a note per row.
  const [noteEntityId, setNoteEntityId] = useState<string | null>(selectedId);
  useEffect(() => {
    if (selectedId === null) {
      setNoteEntityId(null);
      return;
    }
    const timer = window.setTimeout(() => setNoteEntityId(selectedId), NOTE_FOLLOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [selectedId]);

  return (
    <Box
      ref={windowRef}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        bgcolor: 'background.default',
        position: 'relative',
      }}
    >
      <BackgroundJobBanner onCancel={jobRunning ? cancelJob : undefined} />
      <Stack
        direction="row"
        spacing={1}
        alignItems="center"
        sx={{
          px: 1.5,
          py: 1,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
          flexShrink: 0,
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Typography variant="subtitle2" sx={{ mr: 1 }}>
          {t('LWC.desktop.database_window.title', { defaultValue: 'Database' })}
        </Typography>
        {!syncToCentral && (
          <Button
            size="small"
            variant="contained"
            color={databaseView === 'central' ? 'error' : 'success'}
            onClick={() => setDatabaseView((prev) => (prev === 'central' ? 'project' : 'central'))}
            startIcon={<HubOutlinedIcon fontSize="small" />}
            disabled={jobRunning}
          >
            {databaseView === 'central' ? 'Central' : 'Project'}
          </Button>
        )}
        <Autocomplete
          size="small"
          options={(Object.keys(KIND_LABEL) as EntityKind[]).map((value) => ({
            value,
            label: KIND_LABEL[value],
          }))}
          value={{ value: kindFilter, label: KIND_LABEL[kindFilter] }}
          onChange={(_e, option) => option && setKindFilter(option.value)}
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(a, b) => a.value === b.value}
          sx={{ width: 140 }}
          renderInput={(params) => <TextField {...params} label="Type" />}
        />
        {kindFilter === 'thing' && thingTypeOptions.length > 0 && (
          <Autocomplete
            size="small"
            options={thingTypeOptions}
            value={thingTypeOptions.find((option) => option.id === subtypeFilter) ?? null}
            onChange={(_e, option) => setSubtypeFilter(option?.id ?? '')}
            getOptionLabel={(option) => option.label}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            sx={{ width: 160 }}
            renderInput={(params) => (
              <TextField {...params} label={t('LWC.desktop.sidebar.database.subtype_filter')} />
            )}
          />
        )}
        <TextField
          size="small"
          placeholder={t('LWC.desktop.sidebar.database.search_placeholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 220, flex: 1 }}
        />
        <Button size="small" variant="outlined" onClick={() => void reload()} disabled={jobRunning}>
          Reload
        </Button>
        <Chip
          size="small"
          label={
            pendingCount > 0
              ? `Issues ${findings.length} · ${pendingCount} to save`
              : `Issues ${findings.length}`
          }
          color={findings.length || pendingCount ? 'warning' : 'default'}
          onClick={() => setMainPane('issues')}
          variant={mainPane === 'issues' ? 'filled' : 'outlined'}
        />
        <Chip
          size="small"
          label="Detail"
          onClick={() => setMainPane('detail')}
          variant={mainPane === 'detail' ? 'filled' : 'outlined'}
        />
        {(mainPane === 'issues' || findings.length > 0 || pendingCount > 0) && (
          <>
            <Button
              size="small"
              variant="contained"
              onClick={() => void saveAndExitReview()}
              disabled={applyBusy || jobRunning || (findings.length === 0 && pendingCount === 0)}
            >
              {pendingCount > 0 ? `Save ${pendingCount} & exit` : 'Exit review'}
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              onClick={leaveReview}
              disabled={applyBusy || jobRunning}
            >
              Leave without saving
            </Button>
          </>
        )}
      </Stack>

      {loadError && (
        <Typography color="error" sx={{ px: 2, py: 1 }}>
          {loadError}
        </Typography>
      )}

      <Box ref={layoutRef} sx={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <Box
          ref={leftPaneRef}
          style={{ width: fittedPanes.leftWidth }}
          sx={{
            flexShrink: 0,
            bgcolor: 'background.paper',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <DatabaseEntityList
            entities={entities}
            rowPatches={rowPatches}
            filtered={displayed}
            selectedIds={selectedIds}
            loading={listLoading}
            columns={listColumns}
            sort={sort}
            onToggleColumn={toggleColumn}
            onSort={toggleSort}
            onSelect={selectEntity}
            onSelectAllFiltered={selectAllFiltered}
            onClearSelection={clearSelection}
          />
        </Box>
        <PaneDivider
          edge="left"
          label={t('LWC.desktop.database_window.resize_list')}
          value={fittedPanes.leftWidth}
          min={leftPaneBounds.min}
          max={leftPaneBounds.max}
          onPointerDown={beginPaneDrag}
          onResize={resizePane}
        />

        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            p: 2,
            gap: 2,
            overflow: 'auto',
          }}
        >
          {mainPane === 'issues' && (
            <>
              <DatabaseMaintenancePanel
                jobRunning={jobRunning}
                hasStore={Boolean(activeStore)}
                selectedCount={selectedIds.length}
                hasProject={Boolean(rootPath)}
                onBackfill={() => void runBackfill()}
                onAutoClean={() => void runAutoClean()}
                onPlaces={() => setOriginGroupsOpen(true)}
                onScans={() => void runScans()}
                onHarvest={() => void runHarvest()}
              />
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="subtitle2">
                  {currentFinding
                    ? `${findingIndex + 1}/${findings.length}: ${findingKindLabel(currentFinding.kind)}`
                    : pendingCount > 0
                      ? `Queue empty — ${pendingCount} accepted, not saved yet`
                      : 'No issues'}
                </Typography>
                {currentFinding && (
                  <Typography variant="body2" color="text.secondary">
                    {currentFinding.evidence}
                  </Typography>
                )}
                <Box sx={{ flex: 1 }} />
                {bulkAcceptCounts.map(([kind, count]) => (
                  <Button
                    key={kind}
                    size="small"
                    variant="contained"
                    color="secondary"
                    onClick={() => acceptAllOfKind(kind)}
                    disabled={applyBusy}
                  >
                    {`Accept all ${count} ${findingKindLabel(kind)}`}
                  </Button>
                ))}
                {findings.length > 0 && (
                  <>
                    <Button
                      size="small"
                      onClick={() => setFindingIndex((i) => Math.max(0, i - 1))}
                      disabled={applyBusy || findingIndex <= 0}
                    >
                      Prev
                    </Button>
                    <Button
                      size="small"
                      onClick={() => setFindingIndex((i) => Math.min(findings.length - 1, i + 1))}
                      disabled={applyBusy || findingIndex >= findings.length - 1}
                    >
                      Next
                    </Button>
                  </>
                )}
                {currentFinding && (
                  <>
                    {(currentFinding.kind === 'authorityIdDuplicate' ||
                      currentFinding.kind === 'nearDuplicate') && (
                      <Button size="small" onClick={markIntentional} disabled={applyBusy}>
                        Mark intentional
                      </Button>
                    )}
                    <Button size="small" onClick={skipFinding} disabled={applyBusy}>
                      Skip
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      onClick={acceptFinding}
                      disabled={applyBusy || !currentFinding}
                    >
                      {currentFinding.proposal.action === 'merge'
                        ? 'Merge'
                        : currentFinding.proposal.action === 'attachAuthority'
                          ? 'Link'
                          : currentFinding.proposal.action === 'restoreName'
                            ? 'Restore'
                            : currentFinding.proposal.action === 'ingestHarvest'
                              ? 'Insert'
                              : 'Accept'}
                    </Button>
                  </>
                )}
              </Stack>

              {currentFinding?.proposal.action === 'merge' && currentFinding.relatedEntityIds && (
                <Stack direction="row" spacing={1}>
                  {currentFinding.relatedEntityIds.map((id) => (
                    <Chip
                      key={id}
                      label={`Keep ${entityById.get(id)?.names[0] ?? id}`}
                      color={mergeKeepId === id ? 'primary' : 'default'}
                      onClick={() => setMergeKeepId(id)}
                      variant={mergeKeepId === id ? 'filled' : 'outlined'}
                    />
                  ))}
                </Stack>
              )}

              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="stretch">
                {leftCard && (
                  <EntityCompareCard
                    model={leftCard}
                    selected={
                      currentFinding?.proposal.action === 'merge' &&
                      mergeKeepId === currentFinding.entityId
                    }
                    onSelect={
                      currentFinding?.proposal.action === 'merge'
                        ? () => setMergeKeepId(currentFinding.entityId)
                        : undefined
                    }
                  />
                )}
                {rightCard && (
                  <EntityCompareCard
                    model={rightCard}
                    selected={
                      currentFinding?.proposal.action === 'merge' &&
                      Boolean(
                        mergeKeepId &&
                        mergeKeepId !== currentFinding.entityId &&
                        currentFinding.relatedEntityIds?.includes(mergeKeepId),
                      )
                    }
                    onSelect={
                      currentFinding?.proposal.action === 'merge' &&
                      currentFinding.peer?.kind === 'entity'
                        ? (() => {
                            const peerId =
                              currentFinding.peer?.kind === 'entity'
                                ? currentFinding.peer.entityId
                                : null;
                            return peerId ? () => setMergeKeepId(peerId) : undefined;
                          })()
                        : undefined
                    }
                  />
                )}
              </Stack>

              {pendingCount > 0 && (
                <Typography variant="caption" color="text.secondary">
                  Accepted fixes stay local until you click Save &amp; exit.
                </Typography>
              )}
            </>
          )}

          {mainPane === 'detail' && selectedEntity && (
            <>
              {followed?.toId === selectedEntity.id && entityById.has(followed.fromId) && (
                <Button
                  size="small"
                  startIcon={<ArrowBackIcon fontSize="small" />}
                  sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
                  onClick={() => {
                    setFollowed(null);
                    showEntity(followed.fromId);
                  }}
                >
                  {t('LWC.desktop.database_window.back_to', {
                    name: entityLabel(followed.fromId),
                  })}
                </Button>
              )}
              <Stack direction="row" spacing={1} alignItems="center">
                <Button
                  size="small"
                  variant="outlined"
                  disabled={!activeStore}
                  onClick={() => setEditing((current) => !current)}
                >
                  {editing
                    ? t('LWC.desktop.database_window.done')
                    : t('LWC.desktop.database_window.edit')}
                </Button>
                {saveStatus === 'saving' && (
                  <Typography variant="caption" color="text.secondary">
                    {t('LWC.desktop.database_window.saving')}
                  </Typography>
                )}
                {saveStatus === 'saved' && (
                  <Typography variant="caption" color="text.secondary">
                    {t('LWC.desktop.database_window.saved')}
                  </Typography>
                )}
                {saveStatus === 'error' && saveMessage && (
                  <Typography variant="caption" color="error">
                    {saveMessage}
                  </Typography>
                )}
              </Stack>
              {editing && activeStore ? (
                <EntityEditCard
                  entity={selectedEntity}
                  resetToken={editResetToken}
                  store={activeStore}
                  onSaved={refreshEntityRow}
                  onStatus={reportSaveStatus}
                  onUndoable={rememberUndo}
                  projectLang={projectLang}
                  onReview={reviewValue}
                  reviewBusy={reviewBusy}
                  offices={offices}
                  organisations={organisations}
                  places={places}
                  onOpenEntity={followLink}
                  onRecordCreated={addEntityToList}
                />
              ) : (
                <EntityReadingCard
                  entity={selectedEntity}
                  onOpenMap={openSelectedOnMap}
                  onReview={activeStore ? reviewValue : undefined}
                  reviewBusy={reviewBusy}
                  onOpenEntity={followLink}
                  linkedIds={linkedIds}
                />
              )}
            </>
          )}
          {mainPane === 'detail' && !selectedEntity && (
            <Typography color="text.secondary">
              {t('LWC.desktop.database_window.select_entity')}
            </Typography>
          )}
        </Box>

        {!paneLayout.notesCollapsed && (
          <PaneDivider
            edge="right"
            label={t('LWC.desktop.database_window.resize_notes')}
            value={fittedPanes.rightWidth}
            min={rightPaneBounds.min}
            max={rightPaneBounds.max}
            onPointerDown={beginPaneDrag}
            onResize={resizePane}
          />
        )}
        <Box
          ref={rightPaneRef}
          style={{ width: fittedPanes.rightWidth }}
          sx={{
            flexShrink: 0,
            borderLeft: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
          }}
        >
          {paneLayout.notesCollapsed ? (
            <Tooltip title={t('LWC.desktop.database_window.expand_notes')} placement="left">
              <IconButton
                size="small"
                aria-label={t('LWC.desktop.database_window.expand_notes')}
                onClick={() => setNotesCollapsed(false)}
                sx={{ borderRadius: 0, alignSelf: 'center', mt: 0.5 }}
              >
                <ChevronLeftIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          ) : (
            <>
              {selectedEntity && mainPane === 'detail' && (
                <EntityOccurrencePanel
                  rootPath={rootPath}
                  projectKey={selectedEntity.projectKey ?? null}
                />
              )}
              <Stack
                direction="row"
                alignItems="center"
                sx={{ px: 1, minHeight: 36, borderBottom: 1, borderColor: 'divider' }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  {t('LWC.desktop.database_window.tab_notes')}
                </Typography>
                <Tooltip title={t('LWC.desktop.database_window.collapse_notes')}>
                  <IconButton
                    size="small"
                    aria-label={t('LWC.desktop.database_window.collapse_notes')}
                    onClick={() => setNotesCollapsed(true)}
                  >
                    <ChevronRightIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
              <Box sx={{ flex: 1, minHeight: 0, p: 1.5, overflow: 'auto' }}>
                <MemoEntityNoteEditor store={activeStore} entityId={noteEntityId} />
              </Box>
            </>
          )}
        </Box>
      </Box>
      <CurationPreviewDialog
        open={curationPreview != null}
        title={
          curationPreview?.kind === 'autoClean'
            ? t('LWC.desktop.database_window.preview_auto_clean_title')
            : t('LWC.desktop.database_window.preview_backfill_title')
        }
        lines={curationPreview?.lines ?? NO_PREVIEW_LINES}
        excluded={previewExcluded}
        busy={jobRunning}
        onToggle={togglePreviewLine}
        onToggleAll={togglePreviewAll}
        onSetLines={setPreviewLines}
        onApply={() => void applyCurationPreview()}
        onClose={closeCurationPreview}
      />
      <OriginGroupsDialog
        open={originGroupsOpen}
        store={activeStore}
        places={places}
        lang={projectLang}
        onClose={(changed) => {
          setOriginGroupsOpen(false);
          if (changed) void reload();
        }}
      />
      <PlaceComparisonMap
        open={geoMapPin != null}
        pins={geoMapPin ? [geoMapPin] : []}
        title={geoMapPin?.description ?? ''}
        onClose={() => setGeoMapPin(null)}
      />
    </Box>
  );
};
