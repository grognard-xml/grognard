import type { ResolvedTextHit } from './resolveTextHitInXml';
import {
  clearActiveFindHighlightInEditor,
  highlightTextHitInEditor,
  scrollToTextHitInEditor,
} from './selectTextInEditor';
import type { FindHighlightMode } from './types';

/** Jump to a hit by TEI xpath — scroll + optional single-span highlight (undo-safe). */
export const jumpToWysiwygFindHit = (
  { from, to }: { from: ResolvedTextHit; to: ResolvedTextHit },
  highlightMode: FindHighlightMode,
): boolean => {
  if (highlightMode !== 'scroll-only') {
    highlightTextHitInEditor(from, to);
  }

  const scrolled = scrollToTextHitInEditor(from);

  return scrolled;
};

export const clearWysiwygActiveFindHighlight = () => {
  clearActiveFindHighlightInEditor();
};
