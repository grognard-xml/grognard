import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { List as VirtualList, type RowComponentProps } from 'react-window';
import { mintEntityId } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entities';
import {
  PlaceComparisonMap,
  type MapPin,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/mapView/PlaceComparisonMap';
import {
  choiceSummary,
  type OriginGroup,
  type OriginGroupMember,
  type OriginGroupRequest,
  type OriginGroupResponse,
  type Period,
  type PlaceChoice,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/originPlaceMatch';
import { SCRIPT_FONT_SX } from './EntityReadingCard';
import { RecordPicker, type RecordOption, type RecordPick } from './RecordPicker';

const WINDOW = 'LWC.desktop.database_window';
const GROUP_HEIGHT = 48;
const MEMBER_HEIGHT = 30;

export interface OriginGroupsStore {
  sqliteOriginGroups(request: OriginGroupRequest): Promise<OriginGroupResponse>;
  sqliteSearchPlaces(input: {
    query: string;
    startYear?: number | null;
    endYear?: number | null;
  }): Promise<PlaceChoice[]>;
  sqlitePlaceForAuthority(choice: PlaceChoice): Promise<string>;
  sqliteCreatePopulated(input: {
    id: string;
    kind: 'place';
    names: { text: string; language: string | null; isPrimary: boolean; origin: 'user' }[];
  }): Promise<unknown>;
}

const groupKey = (group: OriginGroup): string => `${group.label}\0${group.nationality ?? ''}`;

/** The middle birth and death year of a group, to put places of its time first. */
function groupPeriod(members: OriginGroupMember[]): Period {
  const middle = (years: (number | null | undefined)[]) => {
    const known = years.filter((year): year is number => year != null).sort((a, b) => a - b);
    return known.length ? known[Math.floor(known.length / 2)]! : null;
  };
  return {
    startYear: middle(members.map((member) => member.startYear)),
    endYear: middle(members.map((member) => member.endYear)),
  };
}

interface GroupRowProps {
  groups: OriginGroup[];
  selected: string | null;
  onSelect: (group: OriginGroup) => void;
  describe: (group: OriginGroup) => string;
}

function GroupRow({
  index,
  style,
  groups,
  selected,
  onSelect,
  describe,
}: RowComponentProps<GroupRowProps>) {
  const group = groups[index]!;
  return (
    <ListItemButton
      style={style}
      dense
      selected={selected === groupKey(group)}
      onClick={() => onSelect(group)}
    >
      <ListItemText primary={group.label} secondary={describe(group)} />
    </ListItemButton>
  );
}

interface MemberRowProps {
  members: OriginGroupMember[];
  /** Record ids of the people left out. */
  excluded: ReadonlySet<string>;
  onToggle: (entityId: string) => void;
}

function MemberRow({
  index,
  style,
  members,
  excluded,
  onToggle,
}: RowComponentProps<MemberRowProps>) {
  const member = members[index]!;
  const years =
    member.startYear == null && member.endYear == null
      ? ''
      : `${member.startYear ?? '?'}–${member.endYear ?? '?'}`;
  return (
    <Box style={style} component="label" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <Checkbox
        size="small"
        sx={{ p: 0.5 }}
        checked={!excluded.has(member.entityId)}
        onChange={() => onToggle(member.entityId)}
      />
      <Typography variant="body2" noWrap>
        {member.name}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {years}
      </Typography>
    </Box>
  );
}

/**
 * Places of origin that are only a name, decided once for each name and
 * nationality. Nothing is linked until the user picks a place, and anyone in
 * the group can be left out first.
 */
export function OriginGroupsDialog({
  open,
  store,
  places,
  lang,
  onClose,
}: {
  open: boolean;
  store: OriginGroupsStore | null;
  /** The place records of this database. */
  places: RecordOption[];
  lang: string | null;
  /** `changed`: records or links were written, so the window should reload. */
  onClose: (changed: boolean) => void;
}) {
  const { t } = useTranslation();
  const [groups, setGroups] = useState<OriginGroup[] | null>(null);
  const [group, setGroup] = useState<OriginGroup | null>(null);
  const [members, setMembers] = useState<OriginGroupMember[]>([]);
  const [choices, setChoices] = useState<PlaceChoice[]>([]);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(() => new Set());
  const [picked, setPicked] = useState<RecordPick | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<number[] | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const changed = useRef(false);
  /** The group last asked for, so a slower answer for another is dropped. */
  const wanted = useRef<string | null>(null);

  const select = useCallback(
    async (next: OriginGroup | null) => {
      const key = next ? groupKey(next) : null;
      wanted.current = key;
      setGroup(next);
      setMembers([]);
      setChoices([]);
      setExcluded(new Set());
      setPicked(null);
      if (!store || !next) return;
      try {
        const { members: found = [] } = await store.sqliteOriginGroups({
          op: 'members',
          label: next.label,
          nationality: next.nationality,
        });
        if (wanted.current !== key) return;
        setMembers(found);
        const matches = await store.sqliteSearchPlaces({
          query: next.label,
          ...groupPeriod(found),
        });
        if (wanted.current === key) setChoices(matches);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : String(failure));
      }
    },
    [store],
  );

  /** Reload the groups and go to the one that took the current one's place. */
  const refresh = useCallback(
    async (position: number) => {
      if (!store) return;
      const { groups: found = [] } = await store.sqliteOriginGroups({ op: 'list' });
      setGroups(found);
      await select(found[Math.min(Math.max(position, 0), found.length - 1)] ?? null);
    },
    [select, store],
  );

  useEffect(() => {
    if (!open) return;
    changed.current = false;
    setGroups(null);
    setLast(null);
    setError(null);
    void refresh(0).catch((failure) =>
      setError(failure instanceof Error ? failure.message : String(failure)),
    );
  }, [open, refresh]);

  const describe = useCallback(
    (row: OriginGroup) =>
      `${row.nationality ?? t(`${WINDOW}.no_nationality`)} · ${t(`${WINDOW}.group_people`, { count: row.count })}`,
    [t],
  );

  /** Place records of this database that are written like the group's name. */
  const records = useMemo(
    () => (group ? places.filter((place) => place.name.startsWith(group.label)) : []),
    [group, places],
  );
  const options = useMemo<{ key: string; pick: RecordPick; detail: string }[]>(
    () => [
      ...records.map((record) => ({
        key: record.id,
        pick: { type: 'record', record } as RecordPick,
        detail: record.description ?? '',
      })),
      ...choices.map((choice) => ({
        key: `${choice.places[0]?.source}:${choice.places[0]?.id}`,
        pick: { type: 'authority', choice } as RecordPick,
        detail: [
          choiceSummary(choice),
          choice.places.find((place) => place.description)?.description,
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    ],
    [choices, records],
  );
  const nameOf = (pick: RecordPick) =>
    pick.type === 'record'
      ? pick.record.name
      : pick.type === 'authority'
        ? pick.choice.name
        : pick.name;
  const keyOf = (pick: RecordPick) => options.find((option) => option.pick === pick)?.key;

  const pins = useMemo<MapPin[]>(
    () =>
      choices.flatMap((choice) => {
        const place = choice.places.find((candidate) => candidate.geo);
        if (!place?.geo) return [];
        const id = `${place.source}:${place.id}`;
        return [
          {
            id,
            label: choice.name,
            color: '#d32f2f',
            lat: place.geo.lat,
            lon: place.geo.lon,
            sources: [...new Set(choice.places.map((candidate) => candidate.source))],
            description: choiceSummary(choice),
            memberIds: [id],
          },
        ];
      }),
    [choices],
  );

  const ticked = members.filter((member) => !excluded.has(member.entityId));
  /** People ticked, and the entries of theirs that a decision writes. */
  const kept = ticked.flatMap((member) => member.rowIds);
  const position = group && groups ? groups.findIndex((g) => groupKey(g) === groupKey(group)) : 0;

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  const link = () =>
    act(async () => {
      if (!store || !picked || !group || kept.length === 0) return;
      let placeId: string;
      if (picked.type === 'record') placeId = picked.record.id;
      else if (picked.type === 'authority')
        placeId = await store.sqlitePlaceForAuthority(picked.choice);
      else {
        placeId = mintEntityId('place');
        await store.sqliteCreatePopulated({
          id: placeId,
          kind: 'place',
          names: [{ text: picked.name, language: lang, isPrimary: true, origin: 'user' }],
        });
      }
      changed.current = true;
      await store.sqliteOriginGroups({ op: 'link', rowIds: kept, placeId });
      setLast(kept);
      await refresh(position);
    });

  const keepText = () =>
    act(async () => {
      if (!store || kept.length === 0) return;
      changed.current = true;
      await store.sqliteOriginGroups({ op: 'keepText', rowIds: kept });
      setLast(kept);
      await refresh(position);
    });

  const undo = () =>
    act(async () => {
      if (!store || !last) return;
      await store.sqliteOriginGroups({ op: 'undo', rowIds: last });
      setLast(null);
      await refresh(position);
    });

  const close = () => {
    if (!busy) onClose(changed.current);
  };

  return (
    <Dialog open={open} onClose={close} maxWidth="lg" fullWidth>
      <DialogTitle>{t(`${WINDOW}.origin_groups_title`)}</DialogTitle>
      <DialogContent dividers sx={[{ height: '70vh', p: 0 }, SCRIPT_FONT_SX]}>
        {(busy || !groups) && <LinearProgress />}
        {error && (
          <Typography color="error" variant="body2" sx={{ p: 1 }}>
            {error}
          </Typography>
        )}
        {groups?.length === 0 && (
          <Typography sx={{ p: 2 }}>{t(`${WINDOW}.origin_groups_empty`)}</Typography>
        )}
        {groups && groups.length > 0 && (
          <Stack direction="row" sx={{ height: '100%' }}>
            <List disablePadding sx={{ width: 260, borderRight: 1, borderColor: 'divider' }}>
              <VirtualList
                rowComponent={GroupRow}
                rowCount={groups.length}
                rowHeight={GROUP_HEIGHT}
                rowProps={{
                  groups,
                  selected: group ? groupKey(group) : null,
                  onSelect: (next) => void select(next),
                  describe,
                }}
                style={{ height: '100%' }}
              />
            </List>
            {group && (
              <Stack sx={{ flex: 1, minWidth: 0, p: 2, overflow: 'auto' }} spacing={1.5}>
                <Typography variant="h6" component="h3">
                  {group.label}
                  <Typography component="span" color="text.secondary" sx={{ ml: 1 }}>
                    {describe(group)}
                  </Typography>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t(`${WINDOW}.origin_groups_hint`)}
                </Typography>

                <RadioGroup
                  value={picked ? (keyOf(picked) ?? 'other') : ''}
                  onChange={(_event, value) =>
                    setPicked(options.find((option) => option.key === value)?.pick ?? null)
                  }
                >
                  {options.map((option) => (
                    <FormControlLabel
                      key={option.key}
                      value={option.key}
                      disabled={busy}
                      control={<Radio size="small" />}
                      label={
                        <Box sx={{ py: 0.25 }}>
                          <Typography variant="body2" lang={lang ?? undefined}>
                            {nameOf(option.pick)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {option.pick.type === 'authority'
                              ? `${t(`${WINDOW}.from_authorities`)} · ${option.detail}`
                              : option.detail}
                          </Typography>
                        </Box>
                      }
                    />
                  ))}
                  {picked && !keyOf(picked) && (
                    <FormControlLabel
                      value="other"
                      control={<Radio size="small" />}
                      label={nameOf(picked)}
                    />
                  )}
                </RadioGroup>
                <Stack direction="row" spacing={2} alignItems="center">
                  <RecordPicker
                    key={groupKey(group)}
                    kind="place"
                    records={places}
                    search={(query) =>
                      store!.sqliteSearchPlaces({ query, ...groupPeriod(members) })
                    }
                    label={t(`${WINDOW}.origin_groups_other`)}
                    lang={lang}
                    busy={busy}
                    onPick={setPicked}
                  />
                  {pins.length > 0 && (
                    <Button size="small" onClick={() => setMapOpen(true)}>
                      {t(`${WINDOW}.origin_groups_map`)}
                    </Button>
                  )}
                </Stack>

                <Box>
                  <VirtualList
                    rowComponent={MemberRow}
                    rowCount={members.length}
                    rowHeight={MEMBER_HEIGHT}
                    rowProps={{
                      members,
                      excluded,
                      onToggle: (entityId) =>
                        setExcluded((previous) => {
                          const next = new Set(previous);
                          if (!next.delete(entityId)) next.add(entityId);
                          return next;
                        }),
                    }}
                    style={{ height: Math.min(members.length, 8) * MEMBER_HEIGHT }}
                  />
                </Box>
              </Stack>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {last && (
          <Button onClick={() => void undo()} disabled={busy} sx={{ mr: 'auto' }}>
            {t(`${WINDOW}.origin_groups_undo`)}
          </Button>
        )}
        <Button onClick={close} disabled={busy}>
          {t(`${WINDOW}.origin_groups_close`)}
        </Button>
        {group && (
          <>
            <Button onClick={() => void keepText()} disabled={busy || kept.length === 0}>
              {t(`${WINDOW}.origin_groups_keep_text`, { count: ticked.length })}
            </Button>
            <Button
              variant="contained"
              onClick={() => void link()}
              disabled={busy || !picked || kept.length === 0}
            >
              {t(`${WINDOW}.origin_groups_link`, { count: ticked.length })}
            </Button>
          </>
        )}
      </DialogActions>
      <PlaceComparisonMap
        open={mapOpen}
        pins={pins}
        title={group?.label ?? ''}
        onClose={() => setMapOpen(false)}
        onPinClick={(pin) => {
          const option = options.find((candidate) => candidate.key === pin.id);
          if (option) setPicked(option.pick);
          setMapOpen(false);
        }}
      />
    </Dialog>
  );
}
