/**
 * Which authority places a place of origin can mean. Pure: the authority
 * packs are read elsewhere.
 *
 * One name is often several places, and one place is often several records
 * (one for each period, or one for each authority). Records with the same name
 * that lie close together are offered as one choice; a name alone never picks
 * between choices.
 */
import { clusterByDistance, type GeoPoint } from './geoCluster';

export type PlaceAuthority = 'CBDB' | 'DILA' | 'CHGIS' | 'Wikidata';

export interface PlaceRef {
  source: PlaceAuthority;
  id: string;
}

export interface AuthorityPlace extends PlaceRef {
  name: string;
  names: string[];
  level: string | null;
  startYear: number | null;
  endYear: number | null;
  geo: GeoPoint | null;
  description: string | null;
}

/** Authority records of one name, close enough to be one place. */
export interface PlaceChoice {
  name: string;
  places: AuthorityPlace[];
}

export interface Period {
  startYear?: number | null;
  endYear?: number | null;
}

/** Endings a place name is often written without: 河東 for 河東郡. */
const LEVEL_SUFFIXES = ['郡', '州', '縣', '府', '國'];

/** The authority record a stored reference names, or null. */
export function placeRef(
  reference: string | null | undefined,
  source: string | null | undefined,
): PlaceRef | null {
  const ref = reference?.trim();
  if (!ref || ref.startsWith('#')) return null;
  const qid = /(?:^|\/)(Q\d+)$/.exec(ref)?.[1];
  if (qid) return { source: 'Wikidata', id: qid };
  const dila = /PL\d{6,}$/.exec(ref)?.[0];
  if (dila) return { source: 'DILA', id: dila };
  const from = source?.trim().toUpperCase();
  // A bare number is only an id when its source says whose.
  if (/^\d+$/.test(ref) && ref !== '0' && (from === 'CBDB' || from === 'CHGIS'))
    return { source: from, id: ref };
  return null;
}

export const placeRefKey = (ref: PlaceRef): string => `${ref.source}:${ref.id}`;

export function parsePlaceRow(line: string, source: PlaceAuthority): AuthorityPlace | null {
  let row: {
    authorityId?: unknown;
    primaryName?: string;
    searchStrings?: string[];
    metadata?: {
      subtype?: string;
      startYear?: number;
      endYear?: number;
      geo?: { lat?: number; lon?: number };
      description?: string;
    };
  };
  try {
    row = JSON.parse(line);
  } catch {
    return null;
  }
  const id = String(row.authorityId ?? '').trim();
  const name = row.primaryName?.trim();
  // Bracketed names are the authorities' "unknown" records.
  if (!id || !name || name.startsWith('[')) return null;
  const { lat, lon } = row.metadata?.geo ?? {};
  return {
    source,
    id,
    name,
    names: row.searchStrings?.length ? row.searchStrings : [name],
    level: row.metadata?.subtype ?? null,
    startYear: row.metadata?.startYear ?? null,
    endYear: row.metadata?.endYear ?? null,
    geo: typeof lat === 'number' && typeof lon === 'number' ? { lat, lon } : null,
    description: row.metadata?.description ?? null,
  };
}

/** Records written `query`, or `query` with an administrative ending. */
export function searchPlaces(places: readonly AuthorityPlace[], query: string): AuthorityPlace[] {
  const text = query.trim();
  if (!text) return [];
  const wanted = new Set([
    text,
    ...(LEVEL_SUFFIXES.some((suffix) => text.endsWith(suffix))
      ? []
      : LEVEL_SUFFIXES.map((suffix) => text + suffix)),
  ]);
  return places.filter((place) => place.names.some((name) => wanted.has(name)));
}

export function groupPlaces(places: readonly AuthorityPlace[], proximityKm: number): PlaceChoice[] {
  const byName = new Map<string, AuthorityPlace[]>();
  for (const place of places) {
    const list = byName.get(place.name);
    if (list) list.push(place);
    else byName.set(place.name, [place]);
  }
  const choices: PlaceChoice[] = [];
  for (const [name, list] of byName) {
    const located = list.filter((place) => place.geo);
    for (const cluster of clusterByDistance(
      located.map((place) => place.geo!),
      proximityKm,
    )) {
      choices.push({ name, places: cluster.map((index) => located[index]!) });
    }
    // Without coordinates there is nothing to say two records are one place.
    for (const place of list) if (!place.geo) choices.push({ name, places: [place] });
  }
  return choices;
}

const overlaps = (place: AuthorityPlace, period: Period): boolean => {
  const from = period.startYear ?? period.endYear;
  const to = period.endYear ?? period.startYear;
  if (from == null || to == null) return false;
  if (place.startYear == null && place.endYear == null) return false;
  return (place.startYear ?? -Infinity) <= to && (place.endYear ?? Infinity) >= from;
};

export const choiceOverlaps = (choice: PlaceChoice, period: Period): boolean =>
  choice.places.some((place) => overlaps(place, period));

/** Places that existed in the person's lifetime first, then the best recorded. */
export function rankChoices(choices: readonly PlaceChoice[], period: Period): PlaceChoice[] {
  return [...choices].sort(
    (a, b) =>
      Number(choiceOverlaps(b, period)) - Number(choiceOverlaps(a, period)) ||
      a.name.localeCompare(b.name, 'zh-Hant') ||
      b.places.length - a.places.length,
  );
}

/** "郡 · −204–13, 23–427" */
export function choiceSummary(choice: PlaceChoice): string {
  const levels = [...new Set(choice.places.map((place) => place.level).filter(Boolean))];
  const periods = [
    ...new Set(
      [...choice.places]
        .sort((a, b) => (a.startYear ?? 0) - (b.startYear ?? 0))
        .filter((place) => place.startYear != null || place.endYear != null)
        .map((place) => `${place.startYear ?? '?'}–${place.endYear ?? '?'}`),
    ),
  ];
  const sources = [...new Set(choice.places.map((place) => place.source))];
  return [levels.join('/'), periods.join(', '), sources.join(', ')].filter(Boolean).join(' · ');
}

/** Unlinked places of origin of one name and nationality, decided together. */
export interface OriginGroup {
  label: string;
  nationality: string | null;
  /** People in the group. */
  count: number;
}

export interface OriginGroupMember extends Period {
  /** The person's entries with this name: more than one if it was stored twice. */
  rowIds: number[];
  entityId: string;
  name: string;
}

export type OriginGroupRequest =
  | { op: 'list' }
  | { op: 'members'; label: string; nationality: string | null }
  | { op: 'link'; rowIds: number[]; placeId: string }
  /** Leave these as text, and stop asking. */
  | { op: 'keepText'; rowIds: number[] }
  /** Take back a `link` or `keepText`. */
  | { op: 'undo'; rowIds: number[] };

export interface OriginGroupResponse {
  groups?: OriginGroup[];
  members?: OriginGroupMember[];
  changed?: number;
}
