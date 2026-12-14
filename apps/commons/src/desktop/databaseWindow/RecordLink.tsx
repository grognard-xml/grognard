import LinkIcon from '@mui/icons-material/Link';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlaceChoice } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/originPlaceMatch';
import { RecordPicker, type RecordKind, type RecordOption } from './RecordPicker';

const WINDOW = 'LWC.desktop.database_window';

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
  search,
  onLink,
  onCreate,
  onAuthority,
}: {
  kind: RecordKind;
  /** The value as written, which starts the search. */
  text: string;
  record: RecordOption | null;
  records: RecordOption[];
  lang: string | null;
  busy?: boolean;
  onOpen: (recordId: string) => void;
  onLink: (recordId: string | null) => void;
  onCreate: (name: string) => void;
  search?: (query: string) => Promise<PlaceChoice[]>;
  onAuthority?: (choice: PlaceChoice) => void;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);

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
            onClick={() => setPicking(true)}
            sx={{ color: 'text.secondary', p: 0.25 }}
          >
            <LinkIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    );
  }

  return (
    <RecordPicker
      autoFocus
      alwaysOpen
      kind={kind}
      records={records}
      search={search}
      initialQuery={text}
      label={label}
      lang={lang}
      onClose={() => setPicking(false)}
      onPick={(pick) => {
        setPicking(false);
        if (pick.type === 'record') onLink(pick.record.id);
        else if (pick.type === 'authority') onAuthority?.(pick.choice);
        else onCreate(pick.name);
      }}
    />
  );
}
