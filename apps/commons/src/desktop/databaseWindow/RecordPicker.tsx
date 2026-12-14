import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  choiceSummary,
  type PlaceChoice,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/originPlaceMatch';

const WINDOW = 'LWC.desktop.database_window';

/** An office, organisation, or place record that a value can be linked to. */
export interface RecordOption {
  id: string;
  name: string;
  description?: string | null;
}

export type RecordKind = 'office' | 'org' | 'place';

export type RecordPick =
  | { type: 'record'; record: RecordOption }
  | { type: 'authority'; choice: PlaceChoice }
  | { type: 'create'; name: string };

const nameOf = (pick: RecordPick): string =>
  pick.type === 'record'
    ? pick.record.name
    : pick.type === 'authority'
      ? pick.choice.name
      : pick.name;

const MAX_RECORDS = 30;

/** Places the authorities know by the typed name, fetched as the user types. */
function useAuthorityChoices(
  query: string,
  search: ((query: string) => Promise<PlaceChoice[]>) | undefined,
) {
  const [found, setFound] = useState<{ query: string; choices: PlaceChoice[] }>({
    query: '',
    choices: [],
  });
  const name = query.trim();
  useEffect(() => {
    if (!search || !name) return;
    let current = true;
    const timer = setTimeout(() => {
      void search(name)
        .then((choices) => {
          if (current) setFound({ query: name, choices });
        })
        .catch(() => undefined);
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [name, search]);
  return found.query === name ? found.choices : [];
}

/**
 * Search the records of one kind, and for places the authorities too. With
 * `onPlain`, what is typed can be kept as text without choosing anything.
 */
export function RecordPicker({
  kind,
  records,
  search,
  initialQuery = '',
  label,
  lang,
  autoFocus,
  busy,
  onPick,
  onPlain,
  alwaysOpen,
  onClose,
}: {
  kind: RecordKind;
  records: RecordOption[];
  search?: (query: string) => Promise<PlaceChoice[]>;
  initialQuery?: string;
  label: string;
  lang: string | null;
  autoFocus?: boolean;
  busy?: boolean;
  onPick: (pick: RecordPick) => void;
  onPlain?: (text: string) => void;
  /** Keep the list up, for a picker opened from a button. */
  alwaysOpen?: boolean;
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(initialQuery);
  const authority = useAuthorityChoices(query, search);
  const options = useMemo(() => {
    const name = query.trim();
    const matching = records
      .filter((record) => !name || record.name.includes(name))
      .slice(0, MAX_RECORDS)
      .map((record): RecordPick => ({ type: 'record', record }));
    return [
      ...matching,
      ...authority.map((choice): RecordPick => ({ type: 'authority', choice })),
      ...(name ? [{ type: 'create', name } as RecordPick] : []),
    ];
  }, [authority, query, records]);

  const plain = () => {
    const text = query.trim();
    if (!onPlain || !text) return;
    setQuery('');
    onPlain(text);
  };

  return (
    <Autocomplete<RecordPick, false, false, true>
      open={alwaysOpen ? true : undefined}
      freeSolo
      autoHighlight={alwaysOpen}
      disabled={busy}
      size="small"
      options={options}
      filterOptions={(all) => all}
      inputValue={query}
      value={null}
      onInputChange={(_event, value, reason) => {
        if (reason !== 'reset') setQuery(value);
      }}
      getOptionLabel={(pick) => (typeof pick === 'string' ? pick : nameOf(pick))}
      onChange={(_event, pick) => {
        if (typeof pick === 'string') plain();
        else if (pick) {
          setQuery('');
          onPick(pick);
        }
      }}
      onClose={(_event, reason) => {
        if (reason === 'escape' || reason === 'blur') onClose?.();
      }}
      renderOption={({ key, ...props }, pick) => (
        <Box component="li" key={key} {...props}>
          {pick.type === 'create' ? (
            t(`${WINDOW}.create_${kind}`, { name: pick.name })
          ) : (
            <Box>
              <Typography variant="body2" lang={lang ?? undefined}>
                {nameOf(pick)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {pick.type === 'record'
                  ? pick.record.description
                  : [
                      t(`${WINDOW}.from_authorities`),
                      choiceSummary(pick.choice),
                      pick.choice.places.find((place) => place.description)?.description,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
              </Typography>
            </Box>
          )}
        </Box>
      )}
      // An option has no id of its own when it comes from an authority.
      getOptionKey={(pick) =>
        typeof pick === 'string'
          ? pick
          : pick.type === 'record'
            ? pick.record.id
            : pick.type === 'authority'
              ? `${pick.choice.places[0]?.source}:${pick.choice.places[0]?.id}`
              : 'create'
      }
      renderInput={(params) => (
        <TextField
          {...params}
          autoFocus={autoFocus}
          variant="standard"
          placeholder={label}
          inputProps={{ ...params.inputProps, 'aria-label': label, lang: lang ?? undefined }}
          onBlur={plain}
          onKeyDown={(event) => {
            // Escape closes the search, not the window's edit form.
            if (event.key === 'Escape') event.stopPropagation();
          }}
        />
      )}
      sx={{ width: onPlain ? 320 : 360, flexShrink: 0 }}
    />
  );
}
