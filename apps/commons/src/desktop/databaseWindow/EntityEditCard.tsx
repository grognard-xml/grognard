import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import type { DatePrecision } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { FIXED_LANGUAGE_OPTIONS } from '../../../../../packages/cwrc-leafwriter/src/utilities/languageCodes';
import { isImeKeyboardEvent } from '../tagging/ime';
import { SCRIPT_FONT_SX } from './EntityReadingCard';
import { fieldKeyAction } from './fieldKeys';
import {
  FieldInputError,
  editNameRows,
  fieldUndo,
  personDatesFromEntity,
  repeatableRows,
  workDatesFromEntity,
  writeDescription,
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
}: {
  kind: RepeatableKind;
  title: string;
  entity: EntitySummary;
  /** These rows store no language; the record's primary-name language is the best guess. */
  lang: string | null;
  resetToken: number;
  onCommit: (previous: RepeatableRow, next: RepeatableRow) => Promise<CommitResult>;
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
          <CommitText
            label={row.key ? `${title} ${index + 1}` : t(`${WINDOW}.add_row`, { field: title })}
            lang={lang}
            resetToken={resetToken}
            value={row.text}
            onCommit={(draft) => onCommit(row, { key: row.key, text: draft })}
          />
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
}: {
  entity: EntitySummary;
  store: EntityFieldStore;
  resetToken: number;
  onStatus: (status: SaveStatus, message?: string) => void;
  onSaved: (entityId: string) => Promise<void>;
  onUndoable: (slot: FieldUndo) => void;
}) {
  const { t } = useTranslation();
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
  const primaryLang = entity.nameEntries.find((entry) => entry.type === 'primary')?.lang ?? null;
  const titles = readingNobleTitles(entity);
  const authors = entity.authors.map((author) => author.name.trim()).filter(Boolean);

  return (
    <Box sx={EDIT_CARD_SX}>
      <EditRow label={t(`${SIDEBAR}.name_types.primary`)}>
        <CommitText
          label={t(`${SIDEBAR}.name_types.primary`)}
          lang={primaryLang}
          resetToken={resetToken}
          value={entity.names[0] ?? ''}
          onCommit={(draft, atFocus) =>
            run(entity.names[0] ?? '', draft, writePrimaryName, atFocus)
          }
        />
      </EditRow>
      <EditRow label={t(`${SIDEBAR}.name_types.romanization`)}>
        <CommitText
          label={t(`${SIDEBAR}.name_types.romanization`)}
          resetToken={resetToken}
          value={entity.romanized ?? ''}
          onCommit={(draft, atFocus) => run(entity.romanized ?? '', draft, writeRomanized, atFocus)}
        />
      </EditRow>

      <EditSection title={t(`${SIDEBAR}.names_heading`)}>
        {names.map((row, index) => (
          <NameRow
            key={`${row.type}:${index}`}
            label={t(`${SIDEBAR}.name_types.${row.type}`)}
            resetToken={resetToken}
            row={row}
            languageOptions={languageOptions}
            onCommit={(next, atFocus) =>
              run(
                row,
                next,
                writeTypedName,
                atFocus === undefined ? row : { ...row, text: atFocus },
              )
            }
          />
        ))}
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
          <CommitText
            label={t(`${SIDEBAR}.one_line_description`)}
            debounceMs={900}
            resetToken={resetToken}
            value={entity.description ?? ''}
            onCommit={(draft, atFocus) =>
              run(entity.description ?? '', draft, writeDescription, atFocus)
            }
          />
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
            title={t(`${SIDEBAR}.dynasties`)}
            entity={entity}
            lang={primaryLang}
            resetToken={resetToken}
            onCommit={(previous, next) =>
              run(previous, next, (target, id, nextRow, previousRow) =>
                writeRepeatableRow(target, id, 'dynasty', nextRow, previousRow),
              )
            }
          />
          <RepeatableRows
            kind="origin"
            title={t(`${SIDEBAR}.place_of_origin`)}
            entity={entity}
            lang={primaryLang}
            resetToken={resetToken}
            onCommit={(previous, next) =>
              run(previous, next, (target, id, nextRow, previousRow) =>
                writeRepeatableRow(target, id, 'origin', nextRow, previousRow),
              )
            }
          />
          <RepeatableRows
            kind="office"
            title={t(`${SIDEBAR}.roles_heading`)}
            entity={entity}
            lang={primaryLang}
            resetToken={resetToken}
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
    </Box>
  );
}

function NameRow({
  row,
  label,
  resetToken,
  languageOptions,
  onCommit,
}: {
  row: EditNameRow;
  label: string;
  resetToken: number;
  languageOptions: { code: string; label: string }[];
  onCommit: (next: EditNameRow, atFocus?: string) => Promise<CommitResult>;
}) {
  const [lang, setLang] = useState(row.lang ?? '');
  useEffect(() => {
    setLang(row.lang ?? '');
  }, [row.lang, resetToken]);

  return (
    <EditRow label={label}>
      <Stack direction="row" spacing={1} alignItems="center">
        <CommitText
          label={label}
          resetToken={resetToken}
          lang={row.type === 'translation' ? lang : row.lang}
          value={row.text}
          onCommit={(text, atFocus) => onCommit({ ...row, text, lang: lang || null }, atFocus)}
        />
        {row.type === 'translation' && (
          <TextField
            select
            size="small"
            variant="standard"
            value={lang}
            onChange={(event) => {
              const nextLang = event.target.value;
              setLang(nextLang);
              if (row.text.trim()) {
                void onCommit({ ...row, lang: nextLang || null });
              }
            }}
            sx={{ minWidth: 140 }}
          >
            <MenuItem value="">—</MenuItem>
            {languageOptions.map((option) => (
              <MenuItem key={option.code} value={option.code}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>
        )}
      </Stack>
    </EditRow>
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
