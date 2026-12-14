import LinkIcon from '@mui/icons-material/Link';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import Autocomplete, { createFilterOptions } from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const WINDOW = 'LWC.desktop.database_window';

/** An office or organisation record that a value can be linked to. */
export interface RecordOption {
  id: string;
  name: string;
  description?: string | null;
}

type Choice = RecordOption | { id: null; name: string };

const filterRecords = createFilterOptions<Choice>({
  limit: 50,
  stringify: (choice) => choice.name,
});

/**
 * A value's link: a role to an office record, a nationality to an organisation
 * record. Linked: the record, which opens when clicked, and unlink. Not
 * linked: a button that offers the records, or a new one. Leaving it alone
 * keeps the value as text.
 */
export function RecordLink({
  kind,
  text,
  record,
  records,
  lang,
  busy,
  onOpen,
  onLink,
  onCreate,
}: {
  kind: 'office' | 'org';
  /** The value as written, which starts the search. */
  text: string;
  record: RecordOption | null;
  records: RecordOption[];
  lang: string | null;
  busy?: boolean;
  onOpen: (recordId: string) => void;
  onLink: (recordId: string | null) => void;
  onCreate: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState(text);

  if (record) {
    const unlink = t(`${WINDOW}.unlink_${kind}`);
    return (
      <Stack direction="row" spacing={0.25} alignItems="center" sx={{ flexShrink: 0 }}>
        <Chip
          size="small"
          variant="outlined"
          icon={<LinkIcon />}
          label={record.name}
          lang={lang ?? undefined}
          onClick={() => onOpen(record.id)}
        />
        <Tooltip title={unlink}>
          <span>
            <IconButton
              size="small"
              disabled={busy}
              aria-label={`${unlink}: ${text}`}
              onClick={() => onLink(null)}
              sx={{ color: 'text.secondary', p: 0.25 }}
            >
              <LinkOffIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
    );
  }

  const label = t(`${WINDOW}.link_${kind}`);
  if (!picking) {
    return (
      <Tooltip title={label}>
        <span>
          <IconButton
            size="small"
            disabled={busy}
            aria-label={`${label}: ${text}`}
            onClick={() => {
              setQuery(text);
              setPicking(true);
            }}
            sx={{ color: 'text.secondary', p: 0.25 }}
          >
            <LinkIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    );
  }

  return (
    <Autocomplete<Choice>
      open
      autoHighlight
      size="small"
      options={records}
      inputValue={query}
      onInputChange={(_event, value, reason) => {
        if (reason !== 'reset') setQuery(value);
      }}
      filterOptions={(options, state) => {
        const found = filterRecords(options, state);
        const name = state.inputValue.trim();
        return name ? [...found, { id: null, name }] : found;
      }}
      getOptionLabel={(choice) => choice.name}
      getOptionKey={(choice) => choice.id ?? 'create'}
      onChange={(_event, choice) => {
        if (!choice) return;
        setPicking(false);
        if (choice.id === null) onCreate(choice.name);
        else onLink(choice.id);
      }}
      onClose={(_event, reason) => {
        if (reason === 'escape' || reason === 'blur') setPicking(false);
      }}
      renderOption={({ key, ...props }, choice) => (
        <Box component="li" key={key} {...props}>
          {choice.id === null ? (
            t(`${WINDOW}.create_${kind}`, { name: choice.name })
          ) : (
            <Box>
              <Typography variant="body2" lang={lang ?? undefined}>
                {choice.name}
              </Typography>
              {'description' in choice && choice.description && (
                <Typography variant="caption" color="text.secondary">
                  {choice.description}
                </Typography>
              )}
            </Box>
          )}
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          autoFocus
          variant="standard"
          placeholder={label}
          inputProps={{ ...params.inputProps, 'aria-label': label, lang: lang ?? undefined }}
          onKeyDown={(event) => {
            // Escape closes the search, not the window's edit form.
            if (event.key === 'Escape') event.stopPropagation();
          }}
        />
      )}
      sx={{ width: 260, flexShrink: 0 }}
    />
  );
}
