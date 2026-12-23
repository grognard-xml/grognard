import { resolveTextHitInXml } from './resolveTextHitInXml';
import {
  applyRegexReplacement,
  compileFindLiteralRegex,
  tryCompileFindRegex,
} from './regexPatternUtils';
import { searchDocument } from './textSearchUtils';

const MARKUP_IN_SLICE = /[<>]/;

/** True when the hit lies entirely in one raw XML text run (safe for visual replace). */
export const isReplaceableTextHit = (content: string, start: number, end: number): boolean => {
  if (start < 0 || end <= start || end > content.length) return false;
  if (MARKUP_IN_SLICE.test(content.slice(start, end))) return false;
  return resolveTextHitInXml(content, start, end) !== null;
};

/** True when the hit can be edited directly in XML source mode. */
export const isReplaceableSourceHit = (content: string, start: number, end: number): boolean =>
  start >= 0 && end > start && end <= content.length;

export const replaceHitAtOffset = (
  content: string,
  start: number,
  end: number,
  replacement: string,
): string => content.slice(0, start) + replacement + content.slice(end);

export { applyRegexReplacement } from './regexPatternUtils';

const buildSearchRegex = (query: string, useRegex: boolean, ignoreCase = false): RegExp | null => {
  if (useRegex) return tryCompileFindRegex(query, ignoreCase);
  try {
    return compileFindLiteralRegex(query, ignoreCase);
  } catch {
    return null;
  }
};

export interface ReplaceAllResult {
  content: string;
  count: number;
  skippedNonReplaceable: number;
}

export const replaceAllInContent = (
  content: string,
  query: string,
  replacement: string,
  useRegex: boolean,
  ignoreCase = false,
  allowMarkup = false,
): ReplaceAllResult => {
  // `allowMarkup` is Source mode, so this finds the same matches the results list shows.
  const hits = searchDocument(content, query, useRegex, ignoreCase, !allowMarkup);
  if (hits.length === 0) {
    return { content, count: 0, skippedNonReplaceable: 0 };
  }

  let nextContent = content;
  let count = 0;
  let skippedNonReplaceable = 0;
  let offsetDelta = 0;

  for (const hit of hits) {
    const start = hit.start + offsetDelta;
    const end = hit.end + offsetDelta;

    const canReplace = allowMarkup
      ? isReplaceableSourceHit(nextContent, start, end)
      : isReplaceableTextHit(nextContent, start, end);

    if (!canReplace) {
      skippedNonReplaceable += 1;
      continue;
    }

    let nextReplacement = replacement;
    if (useRegex) {
      const regex = buildSearchRegex(query, true, ignoreCase);
      if (!regex) break;
      regex.lastIndex = start;
      const match = regex.exec(nextContent);
      if (!match || match.index !== start || match[0].length !== end - start) {
        skippedNonReplaceable += 1;
        continue;
      }
      nextReplacement = applyRegexReplacement(match, replacement);
    }

    const updated = replaceHitAtOffset(nextContent, start, end, nextReplacement);
    offsetDelta += nextReplacement.length - (end - start);
    nextContent = updated;
    count += 1;
  }

  return { content: nextContent, count, skippedNonReplaceable };
};
