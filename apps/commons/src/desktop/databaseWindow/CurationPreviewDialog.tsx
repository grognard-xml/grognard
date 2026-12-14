import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { List as VirtualList, type RowComponentProps } from 'react-window';
import { SCRIPT_FONT_SX } from './EntityReadingCard';

const WINDOW = 'LWC.desktop.database_window';

/** One value the preview would write, already worded for the interface language. */
export interface CurationPreviewLine {
  id: string;
  text: string;
  /** Language of the record's primary name, so Japanese and Tibetan names get their fonts. */
  lang: string | null;
  /** The kind of change, already worded. Lines of one kind are ticked together. */
  group?: string;
}

const ROW_HEIGHT = 32;
const MAX_VISIBLE_ROWS = 12;

interface RowProps {
  lines: CurationPreviewLine[];
  excluded: ReadonlySet<string>;
  disabled: boolean;
  onToggle: (id: string) => void;
}

/** Stable row component for react-window. */
function PreviewRow({
  index,
  style,
  lines,
  excluded,
  disabled,
  onToggle,
}: RowComponentProps<RowProps>) {
  const line = lines[index]!;
  const checked = !excluded.has(line.id);
  return (
    <Box
      component="label"
      style={style}
      sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: 'pointer', minWidth: 0 }}
    >
      <Checkbox
        size="small"
        checked={checked}
        disabled={disabled}
        onChange={() => onToggle(line.id)}
        sx={{ p: 0.5 }}
      />
      <Typography
        variant="body2"
        lang={line.lang ?? undefined}
        noWrap
        title={line.text}
        sx={{ minWidth: 0, color: checked ? undefined : 'text.disabled' }}
      >
        {line.text}
      </Typography>
    </Box>
  );
}

/**
 * Backfill and Auto-clean confirmation. Every value has a checkbox, ticked to
 * start with; Apply writes the ticked ones. The list is virtualized, since an
 * Auto-clean over the whole database can list thousands of rows.
 */
export const CurationPreviewDialog = memo(function CurationPreviewDialog({
  open,
  title,
  lines,
  excluded,
  busy,
  onToggle,
  onToggleAll,
  onSetLines,
  onApply,
  onClose,
}: {
  open: boolean;
  title: string;
  lines: CurationPreviewLine[];
  excluded: ReadonlySet<string>;
  busy: boolean;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  /** Tick (`include`) or untick these lines. */
  onSetLines: (ids: string[], include: boolean) => void;
  onApply: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const rowProps = useMemo<RowProps>(
    () => ({ lines, excluded, disabled: busy, onToggle }),
    [busy, excluded, lines, onToggle],
  );
  const groups = useMemo(() => {
    const byLabel = new Map<string, string[]>();
    for (const line of lines) {
      if (!line.group) continue;
      const ids = byLabel.get(line.group);
      if (ids) ids.push(line.id);
      else byLabel.set(line.group, [line.id]);
    }
    return [...byLabel];
  }, [lines]);
  const kept = lines.length - excluded.size;
  const height = Math.min(lines.length, MAX_VISIBLE_ROWS) * ROW_HEIGHT;

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers sx={SCRIPT_FONT_SX}>
        {lines.length > 0 ? (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
                {t(`${WINDOW}.preview_selected`, { count: kept, total: lines.length })}
              </Typography>
              <Button size="small" disabled={busy} onClick={onToggleAll}>
                {excluded.size > 0
                  ? t(`${WINDOW}.preview_select_all`)
                  : t(`${WINDOW}.preview_select_none`)}
              </Button>
            </Box>
            {groups.length > 1 && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  mb: 1,
                  pb: 1,
                  borderBottom: 1,
                  borderColor: 'divider',
                }}
              >
                {groups.map(([label, ids]) => {
                  const ticked = ids.reduce((total, id) => total + (excluded.has(id) ? 0 : 1), 0);
                  return (
                    <FormControlLabel
                      key={label}
                      disabled={busy}
                      control={
                        <Checkbox
                          size="small"
                          checked={ticked === ids.length}
                          indeterminate={ticked > 0 && ticked < ids.length}
                          onChange={() => onSetLines(ids, ticked < ids.length)}
                          sx={{ p: 0.5 }}
                        />
                      }
                      label={
                        <Typography variant="body2">
                          {label}{' '}
                          <Typography component="span" variant="caption" color="text.secondary">
                            {t(`${WINDOW}.preview_selected`, { count: ticked, total: ids.length })}
                          </Typography>
                        </Typography>
                      }
                      sx={{ ml: 0, gap: 0.5 }}
                    />
                  );
                })}
              </Box>
            )}
            <VirtualList
              rowComponent={PreviewRow}
              rowCount={lines.length}
              rowHeight={ROW_HEIGHT}
              rowProps={rowProps}
              style={{ height, width: '100%' }}
            />
          </>
        ) : (
          <Typography variant="body2">{t(`${WINDOW}.preview_empty`)}</Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {t('LWC.desktop.sidebar.database.dialogs.cancel')}
        </Button>
        {lines.length > 0 && (
          <Button variant="contained" onClick={onApply} disabled={busy || kept === 0}>
            {t(`${WINDOW}.preview_apply_count`, { count: kept })}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
});
