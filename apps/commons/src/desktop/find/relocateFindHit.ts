import { contentSignature } from './resultsFreshness';
import { searchDocument } from './textSearchUtils';
import { filterHitsForWysiwygEditor } from './wysiwygVisibleHits';
import type { PendingFindJump } from './types';

/**
 * Where a result's hit lies in `content`, the text the jump is about to resolve against.
 *
 * Results carry offsets into the text they were found in. That is often not the text a click
 * lands in: a project search reads unopened files from disk, but opening one runs it through
 * document preparation (schema paths made absolute, header normalised), and leaving a tab stores
 * the editor's re-serialised XML. Reusing the old offsets there highlights some other text or
 * none (#63). When the fingerprints differ, find the same match again — the nth hit of the query
 * in this file, counted the way the search counted it.
 */
export const relocateFindHit = (
  content: string,
  jump: Pick<
    PendingFindJump,
    'end' | 'ignoreCase' | 'matchIndexInFile' | 'query' | 'searchedSignature' | 'start' | 'useRegex'
  >,
  visualMode: boolean,
): { end: number; start: number } | null => {
  if (!jump.searchedSignature || contentSignature(content) === jump.searchedSignature) {
    return { start: jump.start, end: jump.end };
  }

  let hits = searchDocument(content, jump.query, jump.useRegex, jump.ignoreCase, visualMode);
  if (visualMode) hits = filterHitsForWysiwygEditor(content, hits);
  const hit = hits[jump.matchIndexInFile];
  return hit ? { start: hit.start, end: hit.end } : null;
};
