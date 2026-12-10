import type { EntityOccurrenceHit } from './entityOccurrences';

/** The database window closes when you leave it, so the editor jump listens on the window. */
export const OPEN_ENTITY_OCCURRENCE_EVENT = 'desktop:open-entity-occurrence';

export interface OpenEntityOccurrenceDetail extends Pick<
  EntityOccurrenceHit,
  'column' | 'end' | 'line' | 'matchIndexInFile' | 'query' | 'start'
> {
  contentForJump: string;
  filePath: string;
  searchedSignature: string;
}
