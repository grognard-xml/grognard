import Box from '@mui/material/Box';
import ListItemButton from '@mui/material/ListItemButton';
import Typography from '@mui/material/Typography';
import { useActions } from '@src/overmind';
import { memo, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { List as VirtualList, type RowComponentProps } from 'react-window';
import { SCRIPT_FONT_SX } from './EntityReadingCard';
import { OPEN_ENTITY_OCCURRENCE_EVENT } from './entityOccurrenceJump';
import {
  resolveOccurrenceJump,
  useEntityOccurrences,
  type OccurrenceRow,
} from './useEntityOccurrences';

const WINDOW = 'LWC.desktop.database_window';

/** Room for a caption line and a snippet line, including a Tibetan stack at line-height 1.7. */
const ROW_HEIGHT = 60;

interface OccurrenceRowData {
  rows: OccurrenceRow[];
  onOpen: (row: OccurrenceRow) => void;
}

function OccurrenceListRow({ index, style, rows, onOpen }: RowComponentProps<OccurrenceRowData>) {
  const row = rows[index];
  if (!row) return null;
  return (
    <ListItemButton
      style={style}
      disableRipple
      onClick={() => onOpen(row)}
      sx={{ alignItems: 'flex-start', borderRadius: 1, px: 0.75, py: 0.5 }}
    >
      <Box sx={{ minWidth: 0, width: '100%' }}>
        <Typography variant="caption" color="text.secondary" component="div" noWrap>
          {row.relativePath} · {row.element}
        </Typography>
        <Typography variant="body2" noWrap lang={row.lang ?? undefined} dir="auto">
          {row.snippet}
        </Typography>
      </Box>
    </ListItemButton>
  );
}

/**
 * Passages of the selected entity, above notes. It owns the scan, so progress
 * re-renders only this panel, and it is mounted only while it is visible.
 */
export const EntityOccurrencePanel = memo(function EntityOccurrencePanel({
  rootPath,
  projectKey,
}: {
  rootPath: string | null | undefined;
  projectKey: string | null | undefined;
}) {
  const { t } = useTranslation();
  const { setDesktopWindowMode } = useActions().ui;
  const scan = useEntityOccurrences(rootPath, projectKey);
  const opening = useRef(false);

  const onOpen = useCallback(
    (row: OccurrenceRow) => {
      if (!projectKey || opening.current) return;
      opening.current = true;
      void resolveOccurrenceJump(row, projectKey)
        .then((detail) => {
          if (!detail) return;
          window.dispatchEvent(new CustomEvent(OPEN_ENTITY_OCCURRENCE_EVENT, { detail }));
          setDesktopWindowMode('editor');
        })
        .finally(() => {
          opening.current = false;
        });
    },
    [projectKey, setDesktopWindowMode],
  );

  const rows = scan.kind === 'ready' ? scan.rows : null;
  const rowProps = useMemo(() => ({ rows: rows ?? [], onOpen }), [rows, onOpen]);

  let message: string | null = null;
  if (scan.kind === 'no-key') message = t('LWC.desktop.sidebar.database.no_project_key');
  else if (scan.kind === 'no-project') message = t(`${WINDOW}.occurrences_needs_project`);
  else if (scan.kind === 'scanning') {
    message = t(`${WINDOW}.occurrences_searching`, { done: scan.done, total: scan.total });
  } else if (rows && rows.length === 0) message = t(`${WINDOW}.occurrences_empty`);

  return (
    <Box
      sx={{
        borderBottom: 1,
        borderColor: 'divider',
        maxHeight: '45%',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        minHeight: 0,
      }}
    >
      <Typography
        variant="subtitle2"
        sx={{ px: 1, minHeight: 36, display: 'flex', alignItems: 'center', flexShrink: 0 }}
      >
        {t(`${WINDOW}.occurrences`)}
        {rows && rows.length > 0 ? ` (${rows.length})` : ''}
      </Typography>
      {message && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 1, pb: 1 }}>
          {message}
        </Typography>
      )}
      {rows && rows.length > 0 && (
        <Box
          sx={[
            {
              height: rows.length * ROW_HEIGHT,
              flex: '0 1 auto',
              minHeight: Math.min(rows.length, 2) * ROW_HEIGHT,
              px: 1,
            },
            SCRIPT_FONT_SX,
          ]}
        >
          <VirtualList
            rowComponent={OccurrenceListRow}
            rowCount={rows.length}
            rowHeight={ROW_HEIGHT}
            rowProps={rowProps}
            style={{ height: '100%', width: '100%' }}
          />
        </Box>
      )}
    </Box>
  );
});
