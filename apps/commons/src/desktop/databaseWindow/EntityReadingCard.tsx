import { canonicalNationalityLabel } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/dynastyCrosswalk';
import CheckIcon from '@mui/icons-material/Check';
import ClearIcon from '@mui/icons-material/Clear';
import RoomIcon from '@mui/icons-material/Room';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { Theme } from '@mui/material/styles';
import type { SystemStyleObject } from '@mui/system';
import { Fragment, memo, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SourceBadges } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/SourceBadges';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { openExternalUrl } from '../../../../../packages/cwrc-leafwriter/src/utilities/DOM';
import { TIBETAN_EDITOR_FONT_FAMILY } from '../../../../../packages/cwrc-leafwriter/src/utilities/tibetanEditorFonts';
import { authorityLookupUrl } from '../entityDb/authorityLinks';
import { EntityReviewSection, type ReviewAction } from './EntityReviewSection';
import {
  joinReadingValues,
  readingDateFormatFor,
  readingDateLine,
  readingDescription,
  readingNameLines,
  readingNobleTitles,
  readingPrimaryName,
  readingRomanizedName,
  readingSeparator,
  readingSubtitle,
  type ReadingDateFormat,
  type ReadingName,
} from './readingCard';
import { reviewRows, valueSources, type ReviewField, type ReviewRow } from './reviewRows';

const SIDEBAR = 'LWC.desktop.sidebar.database';
const WINDOW = 'LWC.desktop.database_window';

/**
 * Japanese text keeps Japanese glyph shapes: the app-wide stack puts the
 * Chinese 'Grognard Han' face first for every ideograph. Lato first keeps
 * Latin letters as elsewhere in the app.
 */
const JAPANESE_FONT_FAMILY =
  "Lato, 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic', YuGothic, 'Noto Sans JP', 'Noto Sans CJK JP', Meiryo, sans-serif";

/**
 * Script rules for names tagged with `lang`. Romanized tags (`ja-Latn`,
 * `bo-Latn`) keep the normal stack. Tibetan stacks need a taller line.
 * Untagged Tibetan still renders: the Tibetan stack is the root's fallback.
 */
export const SCRIPT_FONT_SX: SystemStyleObject<Theme> = {
  fontFamily: (theme: { typography: { fontFamily?: string } }) =>
    `${theme.typography.fontFamily ?? 'sans-serif'}, ${TIBETAN_EDITOR_FONT_FAMILY}`,
  '& :lang(bo):not(:lang(bo-Latn))': {
    fontFamily: TIBETAN_EDITOR_FONT_FAMILY,
    lineHeight: 1.7,
  },
  '& :lang(ja):not(:lang(ja-Latn))': { fontFamily: JAPANESE_FONT_FAMILY },
};

const DATE_FORMAT_EVENT = 'desktop:translation-policy-changed';
const DATE_FORMAT_STORAGE_PREFIX = 'grognard.translationPolicy.dateFormat';

/**
 * The date format for the interface language, read from storage once and
 * again only when the settings change (in this window or, through the
 * `storage` event, in another one).
 */
export function useReadingDateFormat(lang: string): ReadingDateFormat {
  const [format, setFormat] = useState(() => readingDateFormatFor(lang));
  useEffect(() => {
    const refresh = () => setFormat(readingDateFormatFor(lang));
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(DATE_FORMAT_STORAGE_PREFIX)) refresh();
    };
    refresh();
    window.addEventListener(DATE_FORMAT_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(DATE_FORMAT_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [lang]);
  return format;
}

/** Names joined with the separator their scripts call for, each keeping its own `lang`. */
/** The authorities one value came from. They stay after the value is accepted. */
function Sources({
  entity,
  field,
  value,
}: {
  entity: EntitySummary;
  field: ReviewField;
  value: string;
}) {
  const sources = valueSources(entity, field, value);
  if (sources.length === 0) return null;
  return (
    <Box component="span" sx={{ ml: 0.5, display: 'inline-flex', verticalAlign: 'middle' }}>
      <SourceBadges label={sources.join('+')} compact />
    </Box>
  );
}

/** Accept and reject beside the value they decide, so it is not listed again below. */
function Decide({
  value,
  row,
  busy,
  onReview,
}: {
  value: string;
  row: ReviewRow;
  busy: boolean;
  onReview: (action: ReviewAction, row: ReviewRow) => void;
}) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={{ ml: 0.5, display: 'inline-flex', verticalAlign: 'middle' }}>
      {(['accept', 'reject'] as const).map((action) => (
        <Tooltip key={action} title={t(`${WINDOW}.review_${action}`)}>
          <span>
            <IconButton
              size="small"
              disabled={busy}
              aria-label={`${t(`${WINDOW}.review_${action}`)}: ${value}`}
              onClick={() => onReview(action, row)}
              sx={{ color: 'text.secondary', p: 0.25 }}
            >
              {action === 'accept' ? (
                <CheckIcon fontSize="small" />
              ) : (
                <ClearIcon fontSize="small" />
              )}
            </IconButton>
          </span>
        </Tooltip>
      ))}
    </Box>
  );
}

/** Values on one line, each with its sources. */
function SourcedList({
  entity,
  field,
  values,
  linkedIds,
  onOpenEntity,
  controls,
}: {
  entity: EntitySummary;
  field: ReviewField;
  values: string[];
  controls: ReactNode[];
  linkedIds?: ReadonlySet<string>;
  onOpenEntity?: (entityId: string) => void;
}) {
  /** The record a value is linked to, if it is one that can be opened. */
  const linkOf = (value: string) =>
    entity.assertions.find(
      (assertion) =>
        assertion.status === 'active' &&
        assertion.link &&
        linkedIds?.has(assertion.link) &&
        (field === 'dynasty'
          ? assertion.element === 'nationality' &&
            canonicalNationalityLabel(assertion.source, assertion.ref, assertion.value) === value
          : assertion.element === (field === 'origin' ? 'placeName' : 'affiliation') &&
            assertion.value === value),
    )?.link;
  return (
    <>
      {values.map((value, index) => {
        const linked = linkOf(value);
        return (
          <Fragment key={value}>
            {index > 0 && readingSeparator(values)}
            {linked && onOpenEntity ? (
              <Link
                component="button"
                variant="body1"
                sx={{ verticalAlign: 'baseline' }}
                onClick={() => onOpenEntity(linked)}
              >
                {value}
              </Link>
            ) : (
              value
            )}
            <Sources entity={entity} field={field} value={value} />
            {controls[index]}
          </Fragment>
        );
      })}
    </>
  );
}

function NameList({
  entity,
  values,
  controls,
}: {
  entity: EntitySummary;
  values: ReadingName[];
  controls: ReactNode[];
}) {
  const separator = readingSeparator(values.map((value) => value.text));
  return (
    <>
      {values.map((value, index) => (
        <Fragment key={value.text}>
          {index > 0 && separator}
          <span lang={value.lang ?? undefined}>{value.text}</span>
          <Sources entity={entity} field="name" value={value.text} />
          {controls[index]}
        </Fragment>
      ))}
    </>
  );
}

const WORK_TYPES = new Set(['book', 'chapter', 'poem', 'painting', 'object']);

const filled = (values: string[]): string[] => values.map((value) => value.trim()).filter(Boolean);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Typography
        variant="body2"
        component="h3"
        color="text.secondary"
        sx={{ fontWeight: 600, mt: 2, mb: 0.5 }}
      >
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function ValueLine({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
      {children}
    </Typography>
  );
}

/**
 * Consultation layout for the selected entity. Empty sections are omitted.
 * The merge queue keeps EntityCompareCard; this is a separate presentation.
 */
export const EntityReadingCard = memo(function EntityReadingCard({
  entity,
  onOpenMap,
  onReview,
  reviewBusy = false,
  onOpenEntity,
  linkedIds,
}: {
  entity: EntitySummary;
  onOpenMap?: () => void;
  /** Accept, reject, or restore one imported value. Without it the review list is hidden. */
  onReview?: (action: ReviewAction, row: ReviewRow) => void;
  reviewBusy?: boolean;
  /** Open a linked record. Without it, linked roles read as text. */
  onOpenEntity?: (entityId: string) => void;
  /** The records that still exist: a link to another one is not offered. */
  linkedIds?: ReadonlySet<string>;
}) {
  const { t, i18n } = useTranslation();
  const dateFormat = useReadingDateFormat(i18n.resolvedLanguage ?? i18n.language);
  const dateLine = readingDateLine(entity, dateFormat);
  const subtitle = readingSubtitle(entity, dateLine);
  const names = readingNameLines(entity);
  const description = readingDescription(entity);
  const nationalities = filled(entity.nationalities);
  const origins = filled(entity.placesOfOrigin);
  const roles = filled(entity.roles);
  const titles = readingNobleTitles(entity);
  const authors = entity.authors.map((author) => author.name.trim()).filter(Boolean);
  const adminLevel = entity.adminLevel?.level?.trim() || null;
  const location = entity.location;
  const primaryName = readingPrimaryName(entity);
  const romanized = readingRomanizedName(entity);
  // A value shown but not yet accepted is decided where it is shown, once.
  const coordinates = location ? `${location.lat} ${location.lon}` : null;
  const pending = onReview ? reviewRows(entity).pending : [];
  const decidedAbove = new Set<string>();
  const decide = (field: ReviewField, value: string | null | undefined) => {
    const row = pending.find(
      (item) => item.field === field && item.value === value && !decidedAbove.has(item.id),
    );
    if (!row || !onReview) return null;
    decidedAbove.add(row.id);
    return <Decide value={row.value} row={row} busy={reviewBusy} onReview={onReview} />;
  };
  // The name lines claim theirs first, so the heading only takes what they lack.
  const nameControls = names.map((line) => line.values.map((value) => decide('name', value.text)));
  const romanizedControls = decide('name', romanized?.text);
  const primaryControls = decide('name', primaryName?.text);

  return (
    <Box sx={[{ width: '100%', maxWidth: 720 }, SCRIPT_FONT_SX]}>
      <Stack direction="row" spacing={1.5} alignItems="baseline" flexWrap="wrap" useFlexGap>
        <Typography
          variant="h4"
          component="h2"
          lang={primaryName?.lang ?? undefined}
          sx={{ fontWeight: 500, lineHeight: 1.25, letterSpacing: 0 }}
        >
          {primaryName?.text ?? t(`${WINDOW}.unnamed`)}
          {primaryControls}
        </Typography>
        {romanized && (
          <Typography
            variant="h6"
            component="span"
            color="text.secondary"
            lang={romanized.lang ?? undefined}
            sx={{ fontWeight: 400 }}
          >
            {romanized.text}
            <Sources entity={entity} field="name" value={romanized.text} />
            {romanizedControls}
          </Typography>
        )}
      </Stack>

      {subtitle && (
        <Typography variant="body1" color="text.secondary" sx={{ mt: 0.5 }}>
          {subtitle}
        </Typography>
      )}

      {(entity.projectKey || entity.centralKey) && (
        <Box sx={{ mt: 0.5 }}>
          {entity.projectKey && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontFamily: 'monospace', display: 'block' }}
            >
              {t(`${SIDEBAR}.project_key`)}: {entity.projectKey}
            </Typography>
          )}
          {entity.centralKey && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontFamily: 'monospace', display: 'block' }}
            >
              {t(`${SIDEBAR}.central_key`)}: {entity.centralKey}
            </Typography>
          )}
        </Box>
      )}

      {entity.authorities.length > 0 && (
        <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ mt: 1.5 }}>
          {entity.authorities.map((auth, index) => {
            const url = authorityLookupUrl(auth);
            return (
              <Chip
                key={`${auth.type}-${auth.value}-${index}`}
                size="small"
                variant="outlined"
                // SourceBadges ignores className, so the wrapper takes MUI's icon class;
                // the margins match the label's padding on the other side.
                icon={
                  <Box component="span" sx={{ display: 'inline-flex' }}>
                    <SourceBadges label={auth.type} compact />
                  </Box>
                }
                label={auth.value}
                sx={{ '& .MuiChip-icon': { ml: '8px', mr: '-2px' } }}
                clickable={Boolean(url)}
                onClick={
                  url
                    ? () => {
                        openExternalUrl(url);
                      }
                    : undefined
                }
              />
            );
          })}
        </Stack>
      )}

      {names.length > 0 && (
        <Section title={t(`${SIDEBAR}.names_heading`)}>
          <Stack spacing={0.5}>
            {names.map((line, lineIndex) => (
              <Box
                key={line.type}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'max-content minmax(0, 1fr)',
                  columnGap: 2,
                  alignItems: 'baseline',
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  {t(`${SIDEBAR}.name_types.${line.type}`)}
                </Typography>
                <Typography variant="body1">
                  <NameList
                    entity={entity}
                    values={line.values}
                    controls={nameControls[lineIndex]!}
                  />
                </Typography>
              </Box>
            ))}
          </Stack>
        </Section>
      )}

      {description && (
        <Section title={t(`${SIDEBAR}.one_line_description`)}>
          <ValueLine>
            {description}
            <Sources entity={entity} field="description" value={description} />
            {decide('description', description)}
          </ValueLine>
        </Section>
      )}

      {entity.kind === 'person' && nationalities.length > 0 && (
        <Section title={t(`${SIDEBAR}.nationality`)}>
          <ValueLine>
            <SourcedList
              entity={entity}
              field="dynasty"
              values={nationalities}
              controls={nationalities.map((value) => decide('dynasty', value))}
              linkedIds={linkedIds}
              onOpenEntity={onOpenEntity}
            />
          </ValueLine>
        </Section>
      )}

      {entity.kind === 'person' && origins.length > 0 && (
        <Section title={t(`${SIDEBAR}.place_of_origin`)}>
          <ValueLine>
            <SourcedList
              entity={entity}
              field="origin"
              values={origins}
              controls={origins.map((value) => decide('origin', value))}
              linkedIds={linkedIds}
              onOpenEntity={onOpenEntity}
            />
          </ValueLine>
        </Section>
      )}

      {entity.kind === 'person' && roles.length > 0 && (
        <Section title={t(`${SIDEBAR}.roles_heading`)}>
          <ValueLine>
            <SourcedList
              entity={entity}
              field="office"
              values={roles}
              controls={roles.map((value) => decide('office', value))}
              linkedIds={linkedIds}
              onOpenEntity={onOpenEntity}
            />
          </ValueLine>
        </Section>
      )}

      {entity.kind === 'person' && titles.length > 0 && (
        <Section title={t(`${SIDEBAR}.noble_titles_heading`)}>
          <ValueLine>{joinReadingValues(titles)}</ValueLine>
        </Section>
      )}

      {entity.kind === 'work' && authors.length > 0 && (
        <Section title={t(`${SIDEBAR}.authors`)}>
          <ValueLine>{joinReadingValues(authors)}</ValueLine>
        </Section>
      )}

      {entity.kind === 'work' && entity.workType && (
        <Section title={t(`${SIDEBAR}.work_type`)}>
          <ValueLine>
            {WORK_TYPES.has(entity.workType)
              ? t(`${SIDEBAR}.work_type_${entity.workType}`)
              : entity.workType}
          </ValueLine>
        </Section>
      )}

      {entity.kind === 'place' && adminLevel && (
        <Section title={t(`${SIDEBAR}.admin_level_heading`)}>
          <ValueLine>
            {adminLevel}
            <Sources entity={entity} field="level" value={adminLevel} />
            {decide('level', adminLevel)}
          </ValueLine>
        </Section>
      )}

      {entity.kind === 'place' && location && (
        <Section title={t(`${SIDEBAR}.coordinates_heading`)}>
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Typography variant="body1">
              {`${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}`}
            </Typography>
            <Sources entity={entity} field="coordinates" value={coordinates!} />
            {decide('coordinates', coordinates)}
            {onOpenMap && (
              <Tooltip title={t(`${SIDEBAR}.show_on_map`)}>
                <IconButton
                  size="small"
                  aria-label={t(`${SIDEBAR}.show_on_map`)}
                  onClick={onOpenMap}
                >
                  <RoomIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
        </Section>
      )}

      {entity.kind === 'thing' && entity.subtype?.trim() && (
        <Section title={t(`${SIDEBAR}.subtype_filter`)}>
          <ValueLine>{entity.subtype.trim()}</ValueLine>
        </Section>
      )}

      {onReview && (
        <EntityReviewSection
          entity={entity}
          dateFormat={dateFormat}
          busy={reviewBusy}
          onReview={onReview}
          shownElsewhere={decidedAbove}
        />
      )}
    </Box>
  );
});
