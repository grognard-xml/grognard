/** Reads the installed place packs for place-of-origin linking. */
import { lookupAuthorityPackRowsByIds, readAuthorityPackFile } from '../authorityPacks';
import {
  groupPlaces,
  parsePlaceRow,
  rankChoices,
  searchPlaces,
  type AuthorityPlace,
  type Period,
  type PlaceChoice,
  type PlaceRef,
} from '../../../../packages/cwrc-leafwriter/src/autoTagging/originPlaceMatch';
import { DEFAULT_PLACE_PROXIMITY_KM } from '../../../../packages/cwrc-leafwriter/src/autoTagging/authorityOverlap';

const PACKS = [
  ['cbdb-places', 'CBDB'],
  ['chgis-places', 'CHGIS'],
  ['dila-places', 'DILA'],
] as const;

/** Parsed packs, kept briefly: an import asks once per person. */
const CACHE_MS = 10 * 60 * 1000;
let cache: { folder: string; at: number; places: Promise<AuthorityPlace[]> } | null = null;

async function load(folder: string): Promise<AuthorityPlace[]> {
  const places: AuthorityPlace[] = [];
  for (const [packId, source] of PACKS) {
    for (const line of await readAuthorityPackFile(folder, packId)) {
      const place = parsePlaceRow(line, source);
      if (place) places.push(place);
    }
  }
  return places;
}

function allPlaces(folder: string): Promise<AuthorityPlace[]> {
  if (!cache || cache.folder !== folder || Date.now() - cache.at > CACHE_MS) {
    cache = { folder, at: Date.now(), places: load(folder) };
    cache.places.catch(() => (cache = null));
  }
  return cache.places;
}

export async function placesByRefs(folder: string, refs: PlaceRef[]): Promise<AuthorityPlace[]> {
  if (refs.length === 0) return [];
  const wanted = new Set(refs.map((ref) => `${ref.source}:${ref.id}`));
  const found = (await allPlaces(folder)).filter((place) =>
    wanted.has(`${place.source}:${place.id}`),
  );
  // Wikidata's place pack is large, so it is read only for the ids asked for.
  const qids = refs.filter((ref) => ref.source === 'Wikidata').map((ref) => ref.id);
  if (qids.length > 0) {
    for (const line of await lookupAuthorityPackRowsByIds(
      folder,
      'wikidata-places-zh-hant',
      qids,
    )) {
      const place = parsePlaceRow(line, 'Wikidata');
      if (place) found.push(place);
    }
  }
  return found;
}

export async function searchAuthorityPlaces(
  folder: string,
  query: string,
  period: Period,
): Promise<PlaceChoice[]> {
  const found = searchPlaces(await allPlaces(folder), query);
  return rankChoices(groupPlaces(found, DEFAULT_PLACE_PROXIMITY_KM), period).slice(0, 40);
}
