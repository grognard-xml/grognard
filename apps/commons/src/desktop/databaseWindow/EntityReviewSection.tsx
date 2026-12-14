import CheckIcon from '@mui/icons-material/Check';
import ClearIcon from '@mui/icons-material/Clear';
import UndoIcon from '@mui/icons-material/Undo';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SourceBadges } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/SourceBadges';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { readingStoredDate, type ReadingDateFormat } from './readingCard';
import { reviewRows, reviewYear, type ReviewField, type ReviewRow } from './reviewRows';

const SIDEBAR = 'LWC.desktop.sidebar.database';
const WINDOW = 'LWC.desktop.database_window';

export type ReviewAction = 'accept' | 'reject' | 'restore';

const FIELD_LABEL_KEY: Record<ReviewField, string> = {
  name: `${WINDOW}.preview_field_name`,
  birth: `${SIDEBAR}.birth`,
  death: `${SIDEBAR}.death`,
  dates: `${SIDEBAR}.dates`,
  description: `${SIDEBAR}.one_line_description`,
  dynasty: `${WINDOW}.preview_field_dynasty`,
  origin: `${WINDOW}.preview_field_origin`,
  office: `${WINDOW}.preview_field_office`,
  title: `${WINDOW}.preview_field_title`,
  author: `${WINDOW}.preview_field_author`,
  coordinates: `${WINDOW}.preview_field_coordinates`,
  level: `${WINDOW}.preview_field_level`,
  authority: `${WINDOW}.preview_field_authority`,
};

/** The value as the card shows it: dates in the interface format, coordinates rounded. */
function displayValue(row: ReviewRow, format: ReadingDateFormat): string {
  if (row.field === 'birth' || row.field === 'death' || row.field === 'dates') {
    return readingStoredDate(
      reviewYear(row.value),
      row.value,
      row.precision,
      row.field === 'death' ? 'd' : 'b',
      format,
    );
  }
  if (row.field === 'coordinates') {
    const [lat, lon] = row.value.split(/\s+/).map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return `${lat!.toFixed(4)}, ${lon!.toFixed(4)}`;
    }
  }
  return row.value;
}

/**
 * Values an authority import wrote, each with accept and reject, as in the
 * sidebar's database panel. Accepting makes a value the user's; rejecting
 * hides it and keeps it from being imported again. Rejected values are behind
 * a toggle, each with restore. Absent when nothing is waiting or rejected.
 */
export const EntityReviewSection = memo(function EntityReviewSection({
  entity,
  dateFormat,
  busy,
  onReview,
  shownElsewhere,
}: {
  entity: EntitySummary;
  dateFormat: ReadingDateFormat;
  busy: boolean;
  onReview: (action: ReviewAction, row: ReviewRow) => void;
  /** Waiting values that already have accept and reject next to them. */
  shownElsewhere?: ReadonlySet<string>;
}) {
  const { t } = useTranslation();
  const [showRejected, setShowRejected] = useState(false);
  const groups = useMemo(() => reviewRows(entity), [entity]);
  const rejected = groups.rejected;
  const pending = shownElsewhere
    ? groups.pending.filter((row) => !shownElsewhere.has(row.id))
    : groups.pending;
  const nameLang = useMemo(() => {
    const byText = new Map<string, string>();
    for (const entry of entity.nameEntries) {
      if (entry.lang && !byText.has(entry.text)) byText.set(entry.text, entry.lang);
    }
    return byText;
  }, [entity.nameEntries]);
  const primaryLang = entity.nameEntries.find((entry) => entry.type === 'primary')?.lang ?? null;

  if (pending.length === 0 && rejected.length === 0) return null;

  const langOf = (row: ReviewRow): string | undefined => {
    if (row.field === 'name') return nameLang.get(row.value) ?? undefined;
    if (['authority', 'coordinates', 'birth', 'death', 'dates', 'level'].includes(row.field)) {
      return undefined;
    }
    return primaryLang ?? undefined;
  };

  const line = (row: ReviewRow, rejectedRow: boolean) => {
    const field = t(FIELD_LABEL_KEY[row.field]);
    const value = displayValue(row, dateFormat);
    const described = `${field} ${row.authorityType ? `${row.authorityType} ` : ''}${value}`;
    return (
      <Box
        key={row.id}
        sx={{
          display: 'grid',
          gridTemplateColumns: 'max-content minmax(0, 1fr) max-content',
          columnGap: 2,
          alignItems: 'center',
          minHeight: 32,
          color: rejectedRow ? 'text.disabled' : undefined,
        }}
      >
        <Typography variant="body2" color={rejectedRow ? 'text.disabled' : 'text.secondary'}>
          {field}
        </Typography>
        <Typography
          variant="body1"
          lang={langOf(row)}
          sx={{
            minWidth: 0,
            overflowWrap: 'anywhere',
            textDecoration: rejectedRow ? 'line-through' : undefined,
          }}
        >
          {row.authorityType && (
            <Box
              component="span"
              sx={{ mr: 0.75, display: 'inline-flex', verticalAlign: 'middle' }}
            >
              <SourceBadges label={row.authorityType} compact />
            </Box>
          )}
          {value}
        </Typography>
        <Stack direction="row" spacing={0.25} alignItems="center">
          {row.sources.length > 0 && !row.authorityType && (
            <SourceBadges label={row.sources.join('+')} compact />
          )}
          {rejectedRow ? (
            <Tooltip title={t(`${WINDOW}.review_restore`)}>
              <span>
                <IconButton
                  size="small"
                  disabled={busy}
                  aria-label={`${t(`${WINDOW}.review_restore`)}: ${described}`}
                  onClick={() => onReview('restore', row)}
                >
                  <UndoIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          ) : (
            <>
              <Tooltip title={t(`${WINDOW}.review_accept`)}>
                <span>
                  <IconButton
                    size="small"
                    disabled={busy}
                    aria-label={`${t(`${WINDOW}.review_accept`)}: ${described}`}
                    onClick={() => onReview('accept', row)}
                  >
                    <CheckIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title={t(`${WINDOW}.review_reject`)}>
                <span>
                  <IconButton
                    size="small"
                    disabled={busy}
                    aria-label={`${t(`${WINDOW}.review_reject`)}: ${described}`}
                    onClick={() => onReview('reject', row)}
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </>
          )}
        </Stack>
      </Box>
    );
  };

  return (
    <Box component="section" aria-labelledby="entity-review-heading">
      <Typography
        id="entity-review-heading"
        variant="body2"
        component="h3"
        color="text.secondary"
        sx={{ fontWeight: 600, mt: 3, mb: 0.25 }}
      >
        {t(`${WINDOW}.review_heading`, { count: pending.length })}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
        {t(`${WINDOW}.review_hint`)}
      </Typography>
      <Stack spacing={0}>{pending.map((row) => line(row, false))}</Stack>
      {rejected.length > 0 && (
        <>
          <Button
            size="small"
            sx={{ mt: 0.5, px: 0.5, minWidth: 0, textTransform: 'none' }}
            aria-expanded={showRejected}
            onClick={() => setShowRejected((value) => !value)}
          >
            {t(showRejected ? `${WINDOW}.review_hide_rejected` : `${WINDOW}.review_show_rejected`, {
              count: rejected.length,
            })}
          </Button>
          {showRejected && <Stack spacing={0}>{rejected.map((row) => line(row, true))}</Stack>}
        </>
      )}
    </Box>
  );
});
