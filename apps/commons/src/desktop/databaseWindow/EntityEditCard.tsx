import CheckIcon from '@mui/icons-material/Check';
import ClearIcon from '@mui/icons-material/Clear';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
} from 'react';
import { useTranslation } from 'react-i18next';
import { mintEntityId } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entities';
import { nameTypeLabel } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/nameTypeLabels';
import { SourceBadges } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/SourceBadges';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import type { DatePrecision } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { FIXED_LANGUAGE_OPTIONS } from '../../../../../packages/cwrc-leafwriter/src/utilities/languageCodes';
import { isImeKeyboardEvent } from '../tagging/ime';
import { SCRIPT_FONT_SX, useReadingDateFormat } from './EntityReadingCard';
import { EntityReviewSection, type ReviewAction } from './EntityReviewSection';
import { fieldKeyAction } from './fieldKeys';
import { RecordLink } from './RecordLink';
import { RecordPicker, type RecordKind, type RecordOption, type RecordPick } from './RecordPicker';
import {
  FieldInputError,
  editNameRows,
  editNameTypes,
  fieldUndo,
  personDatesFromEntity,
  repeatableRows,
  workDatesFromEntity,
  writeDescription,
  writeRecordLink,
  writePersonDates,
  writePrimaryName,
  writeRepeatableRow,
  writeRomanized,
  writeSubtype,
  writeTypedName,
  writeWorkDates,
  writeWorkType,
  type EditNameRow,
  type EntityFieldStore,
  type FieldUndo,
  type PersonDateDraft,
  type RepeatableKind,
  type RepeatableRow,
  type WorkDateDraft,
} from './entityFieldWriters';
import { joinReadingValues, readingNobleTitles } from './readingCard';
import { reviewRows, valueProvenance, type ReviewField, type ReviewRow } from './reviewRows';

const SIDEBAR = 'LWC.desktop.sidebar.database';
const WINDOW = 'LWC.desktop.database_window';

type CommitResult = 'saved' | 'unchanged' | 'error';
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const BIRTH_PRECISIONS: DatePrecision[] = ['', 'b.', 'b. ca.', 'active', 'active ca.', 'fl.'];
const DEATH_PRECISIONS: DatePrecision[] = ['', 'd.', 'd. ca.', 'active to', 'active to ca.'];
const WORK_START_PRECISIONS = ['', 'not before', 'ca.'] as const;
const WORK_END_PRECISIONS = ['', 'not after', 'ca.'] as const;
const WORK_PRECISION_KEYS: Record<string, string> = {
  'not before': 'precision_not_before',
  'not after': 'precision_not_after',
  'ca.': 'precision_work_ca',
};
const WORK_TYPES = ['book', 'chapter', 'poem', 'painting', 'object'] as const;

const PRECISION_KEYS: Partial<Record<DatePrecision, string>> = {
  'b.': 'precision_b',
  'b. ca.': 'precision_b_ca',
  active: 'precision_active',
  'active ca.': 'precision_active_ca',
  'fl.': 'precision_fl',
  'd.': 'precision_d',
  'd. ca.': 'precision_d_ca',
  'active to': 'precision_active_to',
  'active to ca.': 'precision_active_to_ca',
};

/** Enter leaves the year (which saves it). Escape puts back the value from when the field was focused. */
function onYearKeyDown(event: KeyboardEvent<HTMLElement>, revert: () => void) {
  const action = fieldKeyAction(event);
  if (action === 'ignore') {
    if (isImeKeyboardEvent(event)) event.stopPropagation();
    return;
  }
  if (action === 'revert') {
    event.preventDefault();
    event.stopPropagation();
    revert();
    return;
  }
  if (action === 'save') {
    event.preventDefault();
    if (event.target instanceof HTMLElement) event.target.blur();
  }
}

/**
 * Edit-card styles: the reading card's script fonts, and inputs tall enough
 * for Tibetan stacks (MUI fixes the input height to one Latin line).
 */
const EDIT_CARD_SX = [
  { maxWidth: 720, '& .MuiInputBase-input': { height: 'auto', lineHeight: 1.6 } },
  SCRIPT_FONT_SX,
];

/** Language names in the interface language, with the fixed label as a fallback. */
function useLanguageOptions(): { code: string; label: string }[] {
  const { i18n } = useTranslation();
  return useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([i18n.language, 'en'], { type: 'language' });
    } catch {
      names = null;
    }
    return FIXED_LANGUAGE_OPTIONS.map((option) => {
      let label = option.label;
      try {
        const localized = names?.of(option.code);
        if (localized && localized !== option.code) label = localized;
      } catch {
        // A code Intl does not know keeps its fixed label.
      }
      return { code: option.code, label };
    });
  }, [i18n.language]);
}

function EditSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      <Divider sx={{ my: 0.5 }} />
      {children}
    </Box>
  );
}

function EditRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box
      data-entity-field
      sx={{
        display: 'grid',
        gridTemplateColumns: '9rem minmax(0, 1fr)',
        columnGap: 1.5,
        alignItems: 'center',
        py: 0.25,
      }}
    >
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      {children}
    </Box>
  );
}

/**
 * A text field that saves when you leave it or press Enter, and restores the
 * value from when you entered it when you press Escape. Nothing happens while
 * an input method is still composing.
 */
function CommitText({
  value,
  resetToken,
  label,
  lang,
  debounceMs,
  onCommit,
}: {
  value: string;
  resetToken: number;
  label: string;
  lang?: string | null;
  debounceMs?: number;
  /** `atFocus` is the value before this edit began: what undo goes back to. */
  onCommit: (draft: string, atFocus: string) => Promise<CommitResult>;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const composing = useRef(false);
  const atFocus = useRef(value);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!focused.current) {
      setDraft(value);
      atFocus.current = value;
    }
  }, [value]);

  useEffect(() => {
    setDraft(valueRef.current);
    atFocus.current = valueRef.current;
    focused.current = false;
  }, [resetToken]);

  const finish = async (next: string) => {
    const result = await onCommit(next, atFocus.current);
    if (result === 'unchanged') {
      setDraft(valueRef.current);
      atFocus.current = valueRef.current;
    }
  };

  useEffect(() => {
    if (!debounceMs || !focused.current || composing.current) return;
    if (draft.trim() === value.trim()) return;
    const timer = window.setTimeout(() => {
      void finish(draft);
    }, debounceMs);
    return () => window.clearTimeout(timer);
    // finish is recreated each render; the draft and the saved value are the triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, debounceMs, value]);

  return (
    <TextField
      fullWidth
      size="small"
      variant="standard"
      value={draft}
      aria-label={label}
      inputProps={{
        lang: lang || undefined,
        // Unsaved typing: Cmd/Ctrl+Z is the input's own undo, not the window's.
        'data-dirty': draft !== value ? 'true' : undefined,
      }}
      onFocus={() => {
        focused.current = true;
        atFocus.current = draft;
      }}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        focused.current = false;
        if (composing.current) return;
        void finish(draft);
      }}
      onKeyDown={(event) => {
        const action = fieldKeyAction(event);
        if (action === 'ignore') {
          if (isImeKeyboardEvent(event)) event.stopPropagation();
          return;
        }
        if (action === 'revert') {
          event.preventDefault();
          event.stopPropagation();
          setDraft(atFocus.current);
        } else if (action === 'save') {
          event.preventDefault();
          // The handler sits on the field's wrapper; blur the input itself.
          if (event.target instanceof HTMLElement) event.target.blur();
        }
      }}
    />
  );
}

function PersonDatesEditor({
  entity,
  onCommit,
}: {
  entity: EntitySummary;
  onCommit: (next: PersonDateDraft, previous: PersonDateDraft) => Promise<CommitResult>;
}) {
  const { t } = useTranslation();
  const initial = personDatesFromEntity(entity);
  const [draft, setDraft] = useState(initial);
  const saved = useRef(initial);
  const floruit = draft.birthPrecision === 'fl.';

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const birthAtFocus = useRef(draft.birthYear);
  const deathAtFocus = useRef(draft.deathYear);
  const commit = (next: PersonDateDraft) => {
    draftRef.current = next;
    setDraft(next);
    void onCommit(next, saved.current).then((result) => {
      if (result === 'saved') saved.current = next;
      if (result === 'unchanged') setDraft(saved.current);
    });
  };

  return (
    <EditSection title={t(`${SIDEBAR}.dates`)}>
      <EditRow label={floruit ? t(`${SIDEBAR}.floruit_from`) : t(`${SIDEBAR}.birth`)}>
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            size="small"
            variant="standard"
            value={draft.birthYear}
            inputProps={{
              'data-dirty': draft.birthYear !== saved.current.birthYear ? 'true' : undefined,
            }}
            aria-label={floruit ? t(`${SIDEBAR}.floruit_from`) : t(`${SIDEBAR}.birth`)}
            onFocus={() => {
              birthAtFocus.current = draftRef.current.birthYear;
            }}
            onChange={(event) => {
              const next = { ...draftRef.current, birthYear: event.target.value };
              draftRef.current = next;
              setDraft(next);
            }}
            onBlur={() => commit(draftRef.current)}
            onKeyDown={(event) =>
              onYearKeyDown(event, () => {
                const next = { ...draftRef.current, birthYear: birthAtFocus.current };
                draftRef.current = next;
                setDraft(next);
              })
            }
            sx={{ width: 88 }}
          />
          <Stack direction="row" alignItems="center">
            <Checkbox
              size="small"
              checked={draft.birthBce}
              inputProps={{ 'aria-label': t(`${SIDEBAR}.era_bce`) }}
              onChange={(event) => commit({ ...draftRef.current, birthBce: event.target.checked })}
            />
            <Typography variant="caption">{t(`${SIDEBAR}.era_bce`)}</Typography>
          </Stack>
          <TextField
            select
            size="small"
            variant="standard"
            value={draft.birthPrecision}
            aria-label={t(`${SIDEBAR}.birth`)}
            onChange={(event) =>
              commit({ ...draftRef.current, birthPrecision: event.target.value })
            }
            sx={{ minWidth: 96 }}
          >
            {birthOptions(draft.birthPrecision).map((option) => (
              <MenuItem key={option || 'exact'} value={option}>
                {option ? t(`${SIDEBAR}.${PRECISION_KEYS[option]}`) : '—'}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </EditRow>
      <EditRow label={floruit ? t(`${SIDEBAR}.floruit_to`) : t(`${SIDEBAR}.death`)}>
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            size="small"
            variant="standard"
            value={draft.deathYear}
            inputProps={{
              'data-dirty': draft.deathYear !== saved.current.deathYear ? 'true' : undefined,
            }}
            aria-label={floruit ? t(`${SIDEBAR}.floruit_to`) : t(`${SIDEBAR}.death`)}
            onFocus={() => {
              deathAtFocus.current = draftRef.current.deathYear;
            }}
            onChange={(event) => {
              const next = { ...draftRef.current, deathYear: event.target.value };
              draftRef.current = next;
              setDraft(next);
            }}
            onBlur={() => commit(draftRef.current)}
            onKeyDown={(event) =>
              onYearKeyDown(event, () => {
                const next = { ...draftRef.current, deathYear: deathAtFocus.current };
                draftRef.current = next;
                setDraft(next);
              })
            }
            sx={{ width: 88 }}
          />
          <Stack direction="row" alignItems="center">
            <Checkbox
              size="small"
              checked={draft.deathBce}
              inputProps={{ 'aria-label': t(`${SIDEBAR}.era_bce`) }}
              onChange={(event) => commit({ ...draftRef.current, deathBce: event.target.checked })}
            />
            <Typography variant="caption">{t(`${SIDEBAR}.era_bce`)}</Typography>
          </Stack>
          {!floruit && (
            <>
              <TextField
                select
                size="small"
                variant="standard"
                value={draft.deathPrecision}
                aria-label={t(`${SIDEBAR}.death`)}
                onChange={(event) =>
                  commit({ ...draftRef.current, deathPrecision: event.target.value })
                }
                sx={{ minWidth: 96 }}
              >
                {deathOptions(draft.deathPrecision).map((option) => (
                  <MenuItem key={option || 'exact'} value={option}>
                    {option ? t(`${SIDEBAR}.${PRECISION_KEYS[option]}`) : '—'}
                  </MenuItem>
                ))}
              </TextField>
            </>
          )}
        </Stack>
      </EditRow>
    </EditSection>
  );

  function birthOptions(current: string): DatePrecision[] {
    return BIRTH_PRECISIONS.includes(current as DatePrecision)
      ? BIRTH_PRECISIONS
      : [...BIRTH_PRECISIONS, current as DatePrecision];
  }
  function deathOptions(current: string): DatePrecision[] {
    return DEATH_PRECISIONS.includes(current as DatePrecision)
      ? DEATH_PRECISIONS
      : [...DEATH_PRECISIONS, current as DatePrecision];
  }
}

function WorkDatesEditor({
  entity,
  onCommit,
}: {
  entity: EntitySummary;
  onCommit: (next: WorkDateDraft, previous: WorkDateDraft) => Promise<CommitResult>;
}) {
  const { t } = useTranslation();
  const initial = workDatesFromEntity(entity);
  const [draft, setDraft] = useState(initial);
  const saved = useRef(initial);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const commit = (next: WorkDateDraft) => {
    draftRef.current = next;
    setDraft(next);
    void onCommit(next, saved.current).then((result) => {
      if (result === 'saved') saved.current = next;
      if (result === 'unchanged') setDraft(saved.current);
    });
  };
  const update = (patch: Partial<WorkDateDraft>) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
  };
  const startAtFocus = useRef(draft.startYear);
  const endAtFocus = useRef(draft.endYear);

  const row = (end: boolean) => {
    const label = end ? t(`${SIDEBAR}.to`) : t(`${SIDEBAR}.from`);
    const yearKey = end ? 'endYear' : 'startYear';
    const bceKey = end ? 'endBce' : 'startBce';
    const precisionKey = end ? 'endPrecision' : 'startPrecision';
    const atFocus = end ? endAtFocus : startAtFocus;
    const options = end ? WORK_END_PRECISIONS : WORK_START_PRECISIONS;
    return (
      <EditRow label={label}>
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            size="small"
            variant="standard"
            value={draft[yearKey]}
            aria-label={label}
            inputProps={{
              'data-dirty': draft[yearKey] !== saved.current[yearKey] ? 'true' : undefined,
            }}
            onFocus={() => {
              atFocus.current = draftRef.current[yearKey];
            }}
            onChange={(event) => update({ [yearKey]: event.target.value })}
            onBlur={() => commit(draftRef.current)}
            onKeyDown={(event) =>
              onYearKeyDown(event, () => update({ [yearKey]: atFocus.current }))
            }
            sx={{ width: 88 }}
          />
          <Stack direction="row" alignItems="center">
            <Checkbox
              size="small"
              checked={draft[bceKey]}
              inputProps={{ 'aria-label': t(`${SIDEBAR}.era_bce`) }}
              onChange={(event) => commit({ ...draftRef.current, [bceKey]: event.target.checked })}
            />
            <Typography variant="caption">{t(`${SIDEBAR}.era_bce`)}</Typography>
          </Stack>
          <TextField
            select
            size="small"
            variant="standard"
            value={draft[precisionKey]}
            aria-label={label}
            onChange={(event) =>
              commit({ ...draftRef.current, [precisionKey]: event.target.value })
            }
            sx={{ minWidth: 120 }}
          >
            {(options as readonly string[])
              .concat(
                (options as readonly string[]).includes(draft[precisionKey])
                  ? []
                  : [draft[precisionKey]],
              )
              .map((option) => (
                <MenuItem key={option || 'exact'} value={option}>
                  {option && WORK_PRECISION_KEYS[option]
                    ? t(`${SIDEBAR}.${WORK_PRECISION_KEYS[option]}`)
                    : option || '—'}
                </MenuItem>
              ))}
          </TextField>
        </Stack>
      </EditRow>
    );
  };

  return (
    <EditSection title={t(`${SIDEBAR}.dates`)}>
      {row(false)}
      {row(true)}
    </EditSection>
  );
}

/**
 * One person list: the stored rows, then a blank row that adds another.
 * The blank row remounts when the stored rows change, so a saved add does not
 * leave the typed text sitting in the empty field.
 */
function RepeatableRows({
  kind,
  title,
  entity,
  lang,
  resetToken,
  onCommit,
  controls,
  link,
  addField,
}: {
  kind: RepeatableKind;
  title: string;
  entity: EntitySummary;
  /** These rows store no language; the record's primary-name language is the best guess. */
  lang: string | null;
  resetToken: number;
  onCommit: (previous: RepeatableRow, next: RepeatableRow) => Promise<CommitResult>;
  controls: (field: ReviewField, value: string) => ReactNode;
  /** What the value is linked to, for lists whose values name records. */
  link?: (row: RepeatableRow) => ReactNode;
  /** Replaces the blank row's text field, for lists that offer choices. */
  addField?: (title: string) => ReactNode;
}) {
  const { t } = useTranslation();
  const rows = repeatableRows(entity, kind);
  const blankKey = rows
    .map((row) => row.key)
    .filter(Boolean)
    .join('|');
  return (
    <EditSection title={title}>
      {rows.map((row, index) => (
        <EditRow key={row.key ?? `blank:${blankKey}`} label="">
          <Stack direction="row" spacing={1} alignItems="center">
            {!row.key && addField ? (
              addField(title)
            ) : (
              <CommitText
                label={row.key ? `${title} ${index + 1}` : t(`${WINDOW}.add_row`, { field: title })}
                lang={lang}
                resetToken={resetToken}
                value={row.text}
                onCommit={(draft) =>
                  onCommit(row, { key: row.key, keys: row.key ? [row.key] : [], text: draft })
                }
              />
            )}
            {row.key && link?.(row)}
            {row.key && controls(kind, row.text)}
          </Stack>
        </EditRow>
      ))}
    </EditSection>
  );
}

/**
 * Compact edit form. Each field saves itself. Offices, dynasties, and places
 * of origin are one row each, with a blank row to add one. Noble titles and
 * authors stay as text.
 */
export function EntityEditCard({
  entity,
  store,
  resetToken,
  onStatus,
  onSaved,
  onUndoable,
  projectLang,
  onReview,
  reviewBusy = false,
  offices = [],
  organisations = [],
  places = [],
  onOpenEntity,
  onRecordCreated,
}: {
  entity: EntitySummary;
  store: EntityFieldStore;
  resetToken: number;
  onStatus: (status: SaveStatus, message?: string) => void;
  onSaved: (entityId: string) => Promise<void>;
  onUndoable: (slot: FieldUndo) => void;
  /** The project's language, for the local gloss on each name type. */
  projectLang: string | null;
  /** Accept, reject, or restore one imported value. */
  onReview: (action: ReviewAction, row: ReviewRow) => void;
  reviewBusy?: boolean;
  /** The office records a role can be linked to. */
  offices?: RecordOption[];
  organisations?: RecordOption[];
  places?: RecordOption[];
  onOpenEntity?: (entityId: string) => void;
  /** Add a record made here to the window's list, so it can be shown and opened. */
  onRecordCreated?: (entityId: string) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const dateFormat = useReadingDateFormat(i18n.resolvedLanguage ?? i18n.language);
  const entityId = entity.id;

  const languageOptions = useLanguageOptions();

  /**
   * Save one field. `undoTo` is the value from before this edit began, when it
   * differs from the last saved value (a description saves while you type).
   */
  const run = async <T,>(
    previous: T,
    next: T,
    write: (store: EntityFieldStore, entityId: string, next: T, previous: T) => Promise<boolean>,
    undoTo: T = previous,
  ): Promise<CommitResult> => {
    try {
      onStatus('saving');
      const changed = await write(store, entityId, next, previous);
      if (!changed) {
        onStatus('idle');
        return 'unchanged';
      }
      onUndoable(
        fieldUndo(
          entityId,
          async () => {
            await write(store, entityId, undoTo, next);
          },
          async () => {
            await write(store, entityId, next, undoTo);
          },
        ),
      );
      await onSaved(entityId);
      onStatus('saved');
      return 'saved';
    } catch (error) {
      const message =
        error instanceof FieldInputError
          ? t(`${WINDOW}.${error.code}`)
          : error instanceof Error
            ? error.message
            : String(error);
      onStatus('error', message);
      return 'error';
    }
  };

  const names = editNameRows(entity);
  const typeOptions = editNameTypes(entity.kind);
  const typeLabel = (type: EditNameRow['type']) =>
    type === 'unclassified'
      ? t(`${SIDEBAR}.name_types.unclassified`)
      : nameTypeLabel(type, projectLang);
  const primaryLang = entity.nameEntries.find((entry) => entry.type === 'primary')?.lang ?? null;
  const titles = readingNobleTitles(entity);
  const authors = entity.authors.map((author) => author.name.trim()).filter(Boolean);

  const { pending } = reviewRows(entity);
  const provenance = (field: ReviewField, value: string) =>
    valueProvenance(entity, field, value, pending);
  // Waiting values drawn beside a field; the list at the end has the rest.
  const inline: [ReviewField, string][] = [
    ['name', entity.names[0] ?? ''],
    ['name', entity.romanized ?? ''],
    ['description', entity.description ?? ''],
    ...names.map((row): [ReviewField, string] => ['name', row.text]),
    ...(entity.kind === 'person' ? (['dynasty', 'origin', 'office'] as const) : []).flatMap(
      (kind) => repeatableRows(entity, kind).map((row): [ReviewField, string] => [kind, row.text]),
    ),
  ];
  const shownInline = new Set(
    inline.flatMap(([field, value]) => provenance(field, value).pending.map((row) => row.id)),
  );
  /** All waiting rows for one value, accepted or rejected together. */
  const review = (action: ReviewAction, rows: ReviewRow[]) =>
    onReview(action, { ...rows[0]!, keys: rows.flatMap((row) => row.keys) });
  const controls = (field: ReviewField, value: string, showSources = true) => {
    const { sources, pending: waiting } = provenance(field, value);
    return (
      <ValueControls
        value={value}
        sources={showSources ? sources : []}
        busy={reviewBusy}
        onAccept={waiting.length ? () => review('accept', waiting) : undefined}
        onRemove={waiting.length ? () => review('reject', waiting) : undefined}
        removeLabel={t(`${WINDOW}.review_reject`)}
      />
    );
  };

  /** Save one name row, refusing to make a second copy of another row. */
  const commitName = (previous: EditNameRow, next: EditNameRow, undoTo: EditNameRow = previous) =>
    run(
      previous,
      next,
      async (target, id, nextRow, previousRow) => {
        const text = nextRow.text.trim();
        const duplicate =
          nextRow === next &&
          names.some(
            (other) => other !== previous && other.type === nextRow.type && other.text === text,
          );
        if (duplicate) throw new FieldInputError('already_listed');
        return writeTypedName(target, id, nextRow, previousRow);
      },
      undoTo,
    );

  const nameControls = (row: EditNameRow) => {
    const { sources, pending: waiting } = provenance('name', row.text);
    // Rejecting takes every name with these letters. When another field has
    // them too, only this row is removed.
    const shared = entity.nameEntries.filter((entry) => entry.text.trim() === row.text).length > 1;
    const reject = waiting.length > 0 && !shared;
    return (
      <ValueControls
        value={row.text}
        sources={sources}
        busy={reviewBusy}
        onAccept={waiting.length ? () => review('accept', waiting) : undefined}
        onRemove={
          reject
            ? () => review('reject', waiting)
            : () => void commitName(row, { ...row, text: '' })
        }
        removeLabel={reject ? t(`${WINDOW}.review_reject`) : t(`${SIDEBAR}.delete_name`)}
      />
    );
  };

  const linkable = {
    office: { records: offices, byId: new Map(offices.map((record) => [record.id, record])) },
    org: {
      records: organisations,
      byId: new Map(organisations.map((record) => [record.id, record])),
    },
    place: { records: places, byId: new Map(places.map((record) => [record.id, record])) },
  };
  const { startYear, endYear } = entity;
  const searchPlaces = useCallback(
    async (query: string) =>
      (await store.sqliteSearchPlaces?.({ query, startYear, endYear })) ?? [],
    [endYear, startYear, store],
  );
  const linkValue = (row: RepeatableRow, recordId: string | null) =>
    run(row, { ...row, link: recordId }, writeRecordLink);
  /** The record a pick stands for, made first if it does not exist yet. */
  const recordFor = async (kind: RecordKind, pick: RecordPick): Promise<string | null> => {
    if (pick.type === 'record') return pick.record.id;
    try {
      onStatus('saving');
      let id: string;
      if (pick.type === 'authority') {
        if (!store.sqlitePlaceForAuthority) return null;
        id = await store.sqlitePlaceForAuthority(pick.choice);
      } else {
        id = mintEntityId(kind);
        await store.sqliteCreatePopulated({
          id,
          kind,
          names: [{ text: pick.name, language: primaryLang, isPrimary: true, origin: 'user' }],
        });
      }
      await onRecordCreated?.(id);
      return id;
    } catch (error) {
      onStatus('error', error instanceof Error ? error.message : String(error));
      return null;
    }
  };
  const linkPick = async (kind: RecordKind, row: RepeatableRow, pick: RecordPick) => {
    const id = await recordFor(kind, pick);
    if (id) await linkValue(row, id);
  };
  const recordLink = (kind: RecordKind) => (row: RepeatableRow) => (
    <RecordLink
      kind={kind}
      text={row.text}
      record={(row.link && linkable[kind].byId.get(row.link)) || null}
      records={linkable[kind].records}
      lang={primaryLang}
      search={kind === 'place' ? searchPlaces : undefined}
      onOpen={(id) => onOpenEntity?.(id)}
      onLink={(id) => void linkValue(row, id)}
      onCreate={(name) => void linkPick(kind, row, { type: 'create', name })}
      onAuthority={(choice) => void linkPick(kind, row, { type: 'authority', choice })}
    />
  );
  /** Add a place of origin: as typed, or linked to the place picked for it. */
  const addOrigin = async (text: string, pick?: RecordPick) => {
    const link = pick ? await recordFor('place', pick) : null;
    if (pick && !link) return;
    await run<RepeatableRow>(
      { key: null, keys: [], text: '' },
      { key: null, keys: [], text, ...(link ? { link } : {}) },
      (target, id, nextRow, previousRow) =>
        writeRepeatableRow(target, id, 'origin', nextRow, previousRow),
    );
  };
  const addOriginField = (title: string) => (
    <RecordPicker
      kind="place"
      records={places}
      search={searchPlaces}
      label={t(`${WINDOW}.add_row`, { field: title })}
      lang={primaryLang}
      onPlain={(text) => void addOrigin(text)}
      onPick={(pick) =>
        void addOrigin(
          pick.type === 'record'
            ? pick.record.name
            : pick.type === 'authority'
              ? pick.choice.name
              : pick.name,
          pick,
        )
      }
    />
  );

  return (
    <Box sx={EDIT_CARD_SX}>
      <EditRow label={t(`${SIDEBAR}.name_types.primary`)}>
        <Stack direction="row" spacing={1} alignItems="center">
          <CommitText
            label={t(`${SIDEBAR}.name_types.primary`)}
            lang={primaryLang}
            resetToken={resetToken}
            value={entity.names[0] ?? ''}
            onCommit={(draft, atFocus) =>
              run(entity.names[0] ?? '', draft, writePrimaryName, atFocus)
            }
          />
          {controls('name', entity.names[0] ?? '', false)}
        </Stack>
      </EditRow>
      <EditRow label={t(`${SIDEBAR}.name_types.romanization`)}>
        <Stack direction="row" spacing={1} alignItems="center">
          <CommitText
            label={t(`${SIDEBAR}.name_types.romanization`)}
            resetToken={resetToken}
            value={entity.romanized ?? ''}
            onCommit={(draft, atFocus) =>
              run(entity.romanized ?? '', draft, writeRomanized, atFocus)
            }
          />
          {controls('name', entity.romanized ?? '')}
        </Stack>
      </EditRow>

      <EditSection title={t(`${SIDEBAR}.names_heading`)}>
        {names.map((row, index) => (
          <NameRow
            key={index}
            label={`${t(`${SIDEBAR}.names_heading`)} ${index + 1}`}
            resetToken={resetToken}
            row={row}
            typeOptions={typeOptions}
            typeLabel={typeLabel}
            languageOptions={languageOptions}
            controls={nameControls(row)}
            onCommit={(next, atFocus) =>
              commitName(row, next, atFocus === undefined ? row : { ...row, text: atFocus })
            }
          />
        ))}
        <AddNameRow
          key={`${entity.id}:${resetToken}`}
          typeOptions={typeOptions}
          typeLabel={typeLabel}
          languageOptions={languageOptions}
          onAdd={(next) => commitName({ ...next, text: '' }, next)}
        />
      </EditSection>

      {/* Same split as the sidebar: a person has birth and death, a work or an
          office has dates with a precision, other kinds have no dates. */}
      {entity.kind === 'person' && (
        <PersonDatesEditor
          key={personDateKey(entity, resetToken)}
          entity={entity}
          onCommit={(next, previous) => run(previous, next, writePersonDates)}
        />
      )}
      {(entity.kind === 'work' || entity.kind === 'office') && (
        <WorkDatesEditor
          key={workDateKey(entity, resetToken)}
          entity={entity}
          onCommit={(next, previous) => run(previous, next, writeWorkDates)}
        />
      )}

      <EditSection title={t(`${SIDEBAR}.one_line_description`)}>
        <EditRow label={t(`${SIDEBAR}.one_line_description`)}>
          <Stack direction="row" spacing={1} alignItems="center">
            <CommitText
              label={t(`${SIDEBAR}.one_line_description`)}
              debounceMs={900}
              resetToken={resetToken}
              value={entity.description ?? ''}
              onCommit={(draft, atFocus) =>
                run(entity.description ?? '', draft, writeDescription, atFocus)
              }
            />
            {controls('description', entity.description ?? '')}
          </Stack>
        </EditRow>
      </EditSection>

      {entity.kind === 'work' && (
        <EditSection title={t(`${SIDEBAR}.work_type`)}>
          <EditRow label={t(`${SIDEBAR}.work_type`)}>
            <TextField
              select
              fullWidth
              size="small"
              variant="standard"
              value={entity.workType || 'book'}
              onChange={(event) => {
                void run(entity.workType || 'book', event.target.value, writeWorkType);
              }}
            >
              {WORK_TYPES.map((type) => (
                <MenuItem key={type} value={type}>
                  {t(`${SIDEBAR}.work_type_${type}`)}
                </MenuItem>
              ))}
            </TextField>
          </EditRow>
        </EditSection>
      )}

      {entity.kind === 'thing' && (
        <EditSection title={t(`${SIDEBAR}.subtype_filter`)}>
          <EditRow label={t(`${SIDEBAR}.subtype_filter`)}>
            <CommitText
              label={t(`${SIDEBAR}.subtype_filter`)}
              resetToken={resetToken}
              value={entity.subtype ?? ''}
              onCommit={(draft, atFocus) => run(entity.subtype ?? '', draft, writeSubtype, atFocus)}
            />
          </EditRow>
        </EditSection>
      )}

      {entity.kind === 'person' && (
        <>
          <RepeatableRows
            kind="dynasty"
            link={recordLink('org')}
            title={t(`${SIDEBAR}.dynasties`)}
            entity={entity}
            lang={primaryLang}
            resetToken={resetToken}
            controls={controls}
            onCommit={(previous, next) =>
              run(previous, next, (target, id, nextRow, previousRow) =>
                writeRepeatableRow(target, id, 'dynasty', nextRow, previousRow),
              )
            }
          />
          <RepeatableRows
            kind="origin"
            link={recordLink('place')}
            addField={addOriginField}
            title={t(`${SIDEBAR}.place_of_origin`)}
            entity={entity}
            lang={primaryLang}
            resetToken={resetToken}
            controls={controls}
            onCommit={(previous, next) =>
              run(previous, next, (target, id, nextRow, previousRow) =>
                writeRepeatableRow(target, id, 'origin', nextRow, previousRow),
              )
            }
          />
          <RepeatableRows
            kind="office"
            title={t(`${SIDEBAR}.roles_heading`)}
            link={recordLink('office')}
            entity={entity}
            lang={primaryLang}
            resetToken={resetToken}
            controls={controls}
            onCommit={(previous, next) =>
              run(previous, next, (target, id, nextRow, previousRow) =>
                writeRepeatableRow(target, id, 'office', nextRow, previousRow),
              )
            }
          />
        </>
      )}
      {entity.kind === 'person' && titles.length > 0 && (
        <ReadOnly title={t(`${SIDEBAR}.noble_titles_heading`)} text={joinReadingValues(titles)} />
      )}
      {entity.kind === 'work' && authors.length > 0 && (
        <ReadOnly title={t(`${SIDEBAR}.authors`)} text={joinReadingValues(authors)} />
      )}
      {entity.kind === 'place' && entity.adminLevel?.level?.trim() && (
        <ReadOnly
          title={t(`${SIDEBAR}.admin_level_heading`)}
          text={entity.adminLevel.level.trim()}
        />
      )}
      {entity.kind === 'place' && entity.location && (
        <ReadOnly
          title={t(`${SIDEBAR}.coordinates_heading`)}
          text={`${entity.location.lat.toFixed(4)}, ${entity.location.lon.toFixed(4)}`}
        />
      )}
      {/* Values with no field of their own above, and the rejected ones. */}
      <EntityReviewSection
        entity={entity}
        dateFormat={dateFormat}
        busy={reviewBusy}
        onReview={onReview}
        shownElsewhere={shownInline}
      />
    </Box>
  );
}

/** Source badges, then accept while a value waits, then reject or delete. */
function ValueControls({
  value,
  sources,
  busy,
  onAccept,
  onRemove,
  removeLabel,
}: {
  value: string;
  sources: string[];
  busy: boolean;
  onAccept?: () => void;
  onRemove?: () => void;
  removeLabel: string;
}) {
  const { t } = useTranslation();
  if (sources.length === 0 && !onAccept && !onRemove) return null;
  const acceptLabel = t(`${WINDOW}.review_accept`);
  const button = (label: string, onClick: () => void, icon: ReactNode) => (
    <Tooltip title={label}>
      <span>
        <IconButton
          size="small"
          disabled={busy}
          aria-label={`${label}: ${value}`}
          onClick={onClick}
          sx={{ color: 'text.secondary', p: 0.25 }}
        >
          {icon}
        </IconButton>
      </span>
    </Tooltip>
  );
  return (
    <Stack direction="row" spacing={0.25} alignItems="center" sx={{ flexShrink: 0 }}>
      {sources.length > 0 && <SourceBadges label={sources.join('+')} />}
      {onAccept && button(acceptLabel, onAccept, <CheckIcon fontSize="small" />)}
      {onRemove && button(removeLabel, onRemove, <ClearIcon fontSize="small" />)}
    </Stack>
  );
}

/** The type of a name: type to filter the list, or scroll it. */
function NameTypeField({
  value,
  options,
  label,
  getLabel,
  onChange,
}: {
  value: EditNameRow['type'] | null;
  options: EditNameRow['type'][];
  label: string;
  getLabel: (type: EditNameRow['type']) => string;
  onChange: (type: EditNameRow['type'] | null) => void;
}) {
  // A stored type outside the list for this kind still shows as itself.
  const all = value && !options.includes(value) ? [...options, value] : options;
  return (
    <Autocomplete
      size="small"
      autoHighlight
      openOnFocus
      options={all}
      value={value}
      getOptionLabel={getLabel}
      onChange={(_event, next) => onChange(next)}
      renderInput={(params) => (
        <TextField
          {...params}
          variant="standard"
          placeholder={label}
          inputProps={{ ...params.inputProps, 'aria-label': label }}
        />
      )}
      sx={{ width: 200, flexShrink: 0 }}
    />
  );
}

function LanguageField({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { code: string; label: string }[];
  onChange: (code: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <TextField
      select
      size="small"
      variant="standard"
      aria-label={t(`${SIDEBAR}.translation_language`)}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      sx={{ minWidth: 100 }}
    >
      <MenuItem value="">—</MenuItem>
      {options.map((option) => (
        <MenuItem key={option.code} value={option.code}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

function NameRow({
  row,
  label,
  resetToken,
  typeOptions,
  typeLabel,
  languageOptions,
  controls,
  onCommit,
}: {
  row: EditNameRow;
  label: string;
  resetToken: number;
  typeOptions: EditNameRow['type'][];
  typeLabel: (type: EditNameRow['type']) => string;
  languageOptions: { code: string; label: string }[];
  controls: ReactNode;
  onCommit: (next: EditNameRow, atFocus?: string) => Promise<CommitResult>;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState(row.type);
  const [lang, setLang] = useState(row.lang ?? '');
  useEffect(() => {
    setType(row.type);
    setLang(row.lang ?? '');
  }, [row.type, row.text, row.lang, resetToken]);

  /** Save a new type or language. A translation waits until it has a language. */
  const change = (nextType: EditNameRow['type'], nextLang: string) => {
    setType(nextType);
    setLang(nextLang);
    if (nextType === 'translation' && !nextLang) return;
    void onCommit({ ...row, type: nextType, lang: nextLang || null });
  };

  return (
    <Stack data-entity-field direction="row" spacing={1} alignItems="center" sx={{ py: 0.25 }}>
      <CommitText
        label={label}
        resetToken={resetToken}
        lang={type === 'translation' ? lang : row.lang}
        value={row.text}
        onCommit={(text, atFocus) => onCommit({ ...row, text, lang: lang || null }, atFocus)}
      />
      <NameTypeField
        value={type}
        options={typeOptions}
        label={`${t(`${WINDOW}.name_type`)}: ${row.text}`}
        getLabel={typeLabel}
        onChange={(next) => change(next ?? 'unclassified', lang)}
      />
      {type === 'translation' && (
        <LanguageField
          value={lang}
          options={languageOptions}
          onChange={(next) => change(type, next)}
        />
      )}
      {controls}
    </Stack>
  );
}

/** The empty row: a name, its type, and Add or Enter. */
function AddNameRow({
  typeOptions,
  typeLabel,
  languageOptions,
  onAdd,
}: {
  typeOptions: EditNameRow['type'][];
  typeLabel: (type: EditNameRow['type']) => string;
  languageOptions: { code: string; label: string }[];
  onAdd: (row: EditNameRow) => Promise<CommitResult>;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [type, setType] = useState<EditNameRow['type'] | null>(null);
  const [lang, setLang] = useState('');
  const ready = Boolean(text.trim()) && (type !== 'translation' || Boolean(lang));
  const add = async () => {
    if (!ready) return;
    const result = await onAdd({ type: type ?? 'unclassified', text, lang: lang || null });
    if (result !== 'saved') return;
    setText('');
    setType(null);
    setLang('');
  };
  const placeholder = t(`${SIDEBAR}.add_name_placeholder`);

  return (
    <Stack data-entity-field direction="row" spacing={1} alignItems="center" sx={{ py: 0.25 }}>
      <TextField
        fullWidth
        size="small"
        variant="standard"
        placeholder={placeholder}
        value={text}
        lang={(type === 'translation' && lang) || undefined}
        inputProps={{ 'aria-label': placeholder, 'data-dirty': text ? 'true' : undefined }}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (isImeKeyboardEvent(event)) {
            event.stopPropagation();
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            void add();
          }
        }}
      />
      <NameTypeField
        value={type}
        options={typeOptions}
        label={t(`${WINDOW}.name_type`)}
        getLabel={typeLabel}
        onChange={setType}
      />
      {type === 'translation' && (
        <LanguageField value={lang} options={languageOptions} onChange={setLang} />
      )}
      <Button size="small" variant="outlined" disabled={!ready} onClick={() => void add()}>
        {t(`${SIDEBAR}.add_name`)}
      </Button>
    </Stack>
  );
}

function ReadOnly({ title, text }: { title: string; text: string }) {
  return (
    <EditSection title={title}>
      <Typography variant="body2">{text}</Typography>
    </EditSection>
  );
}

function personDateKey(entity: EntitySummary, resetToken: number): string {
  const dates = personDatesFromEntity(entity);
  return `${entity.id}:${resetToken}:${JSON.stringify(dates)}`;
}

function workDateKey(entity: EntitySummary, resetToken: number): string {
  return `${entity.id}:${resetToken}:${JSON.stringify(workDatesFromEntity(entity))}`;
}
