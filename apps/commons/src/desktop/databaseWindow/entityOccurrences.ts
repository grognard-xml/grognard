/** One tagged passage of a project key inside a single XML file. */
export interface EntityOccurrenceHit {
  /** Local element name, such as `persName`. */
  element: string;
  /** The element's text plus a little context, one line, at most 60 characters. */
  snippet: string;
  /** The passage's language: the element's `xml:lang`, else the nearest ancestor's. */
  lang: string | null;
  /** Highlight range: the inner text, or the opening tag when the element is empty. */
  start: number;
  end: number;
  line: number;
  column: number;
  /** The key attribute exactly as written, such as `key="person-51"`. */
  query: string;
  /** Which copy of `query` this is in the file, counting from zero. */
  matchIndexInFile: number;
}

/** Snippet length in user-perceived characters (a Tibetan stack or a rare Han character is one). */
const SNIPPET_LIMIT = 60;
/** Raw XML read on each side of the element for context. */
const CONTEXT_CHARS = 320;
/**
 * How far into an element to look for its text and end tag. A key on a large
 * element (a whole `<div>`) would otherwise make each hit read the element to its end.
 */
const ELEMENT_SCAN_LIMIT = 4000;

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------

const findTagEnd = (content: string, tagStart: number): number => {
  let quote: '"' | "'" | null = null;
  for (let j = tagStart + 1; j < content.length; j++) {
    const ch = content[j];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '>') return j;
  }
  return -1;
};

const localNameOf = (rawName: string): string => {
  const colon = rawName.lastIndexOf(':');
  return colon >= 0 ? rawName.slice(colon + 1) : rawName;
};

/** XML names may use any script, not only ASCII. */
const elementLocalName = (tagInner: string): string => {
  const match = tagInner.match(/^([^\s/>]+)/);
  return match ? localNameOf(match[1]) : '';
};

const isSelfClosing = (tagInner: string): boolean => /\/\s*$/.test(tagInner);

const skipSpecial = (content: string, index: number): number | null => {
  if (content.startsWith('<!--', index)) {
    const end = content.indexOf('-->', index + 4);
    return end < 0 ? content.length : end + 3;
  }
  if (content.startsWith('<![CDATA[', index)) {
    const end = content.indexOf(']]>', index + 9);
    return end < 0 ? content.length : end + 3;
  }
  return null;
};

const isSpace = (ch: string | undefined) => ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r';

/**
 * Calls `visit` for each attribute of a start tag until it returns true.
 * `nameStart` and `valueEnd` are offsets inside `tagInner`.
 */
const forEachAttribute = (
  tagInner: string,
  visit: (rawName: string, value: string, nameStart: number, valueEnd: number) => boolean,
): void => {
  let i = 0;
  while (i < tagInner.length && !isSpace(tagInner[i]) && tagInner[i] !== '/') i += 1;
  while (i < tagInner.length) {
    while (i < tagInner.length && isSpace(tagInner[i])) i += 1;
    if (i >= tagInner.length || tagInner[i] === '/') return;
    const nameStart = i;
    while (
      i < tagInner.length &&
      tagInner[i] !== '=' &&
      !isSpace(tagInner[i]) &&
      tagInner[i] !== '/'
    ) {
      i += 1;
    }
    const rawName = tagInner.slice(nameStart, i);
    while (i < tagInner.length && isSpace(tagInner[i])) i += 1;
    if (tagInner[i] !== '=') continue;
    i += 1;
    while (i < tagInner.length && isSpace(tagInner[i])) i += 1;
    const quote = tagInner[i];
    if (quote !== '"' && quote !== "'") return;
    const valueStart = i + 1;
    const valueEnd = tagInner.indexOf(quote, valueStart);
    if (valueEnd < 0) return;
    if (visit(rawName, tagInner.slice(valueStart, valueEnd), nameStart, valueEnd)) return;
    i = valueEnd + 1;
  }
};

/**
 * The `key` attribute whose value is exactly `projectKey`.
 * `person-5` does not match `person-51`. Either quote style counts.
 */
const readKeyAttribute = (
  tagInner: string,
  projectKey: string,
): { query: string; offsetInTag: number } | null => {
  let found: { query: string; offsetInTag: number } | null = null;
  forEachAttribute(tagInner, (rawName, value, nameStart, valueEnd) => {
    if (localNameOf(rawName) !== 'key' || value !== projectKey) return false;
    found = { query: tagInner.slice(nameStart, valueEnd + 1), offsetInTag: nameStart };
    return true;
  });
  return found;
};

const readXmlLang = (tagInner: string): string | null => {
  if (!tagInner.includes('lang')) return null;
  let lang: string | null = null;
  forEachAttribute(tagInner, (rawName, value) => {
    if (rawName !== 'xml:lang') return false;
    lang = value.trim() || null;
    return true;
  });
  return lang;
};

/** Every `key` attribute value in a file. Cheap, and may over-include (comments); used to skip files. */
export const extractKeyValues = (content: string): Set<string> => {
  const keys = new Set<string>();
  const pattern = /\bkey\s*=\s*(["'])(.*?)\1/g;
  for (let match = pattern.exec(content); match; match = pattern.exec(content)) {
    keys.add(match[2]!);
  }
  return keys;
};

const elementBounds = (
  content: string,
  tagEnd: number,
  localName: string,
  selfClosing: boolean,
): { innerStart: number; innerEnd: number; elementEnd: number } => {
  const innerStart = tagEnd + 1;
  if (selfClosing) return { innerStart, innerEnd: innerStart, elementEnd: innerStart };
  const limit = Math.min(content.length, innerStart + ELEMENT_SCAN_LIMIT);
  let depth = 1;
  let i = innerStart;
  while (i < limit) {
    if (content[i] !== '<') {
      i += 1;
      continue;
    }
    const skipped = skipSpecial(content, i);
    if (skipped != null) {
      i = skipped;
      continue;
    }
    const end = findTagEnd(content, i);
    if (end < 0) break;
    const inner = content.slice(i + 1, end);
    if (inner.startsWith('?') || inner.startsWith('!')) {
      i = end + 1;
      continue;
    }
    if (inner.startsWith('/')) {
      if (elementLocalName(inner.slice(1).trimStart()) === localName) {
        depth -= 1;
        if (depth === 0) return { innerStart, innerEnd: i, elementEnd: end + 1 };
      }
      i = end + 1;
      continue;
    }
    if (elementLocalName(inner) === localName && !isSelfClosing(inner)) depth += 1;
    i = end + 1;
  }
  // Not closed within the limit: show the beginning of the element.
  return { innerStart, innerEnd: limit, elementEnd: limit };
};

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

const decodeEntity = (entity: string): string => {
  switch (entity) {
    case '&amp;':
      return '&';
    case '&lt;':
      return '<';
    case '&gt;':
      return '>';
    case '&quot;':
      return '"';
    case '&apos;':
      return "'";
    default: {
      const decimal = entity.match(/^&#(\d+);$/);
      if (decimal) return String.fromCodePoint(Number(decimal[1]));
      const hex = entity.match(/^&#x([0-9a-fA-F]+);$/);
      if (hex) return String.fromCodePoint(parseInt(hex[1], 16));
      return entity;
    }
  }
};

/** Tags and comments removed, entities decoded. Whitespace is left as it is. */
const rawText = (fragment: string): string => {
  let out = '';
  let i = 0;
  while (i < fragment.length) {
    if (fragment.startsWith('<!--', i)) {
      const end = fragment.indexOf('-->', i + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    if (fragment.startsWith('<![CDATA[', i)) {
      const end = fragment.indexOf(']]>', i + 9);
      if (end < 0) break;
      out += fragment.slice(i + 9, end);
      i = end + 3;
      continue;
    }
    if (fragment[i] === '<') {
      const end = findTagEnd(fragment, i);
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    if (fragment[i] === '&') {
      const semi = fragment.indexOf(';', i + 1);
      if (semi !== -1 && semi - i <= 12) {
        out += decodeEntity(fragment.slice(i, semi + 1));
        i = semi + 1;
        continue;
      }
      // An entity cut off at the end of a context slice.
      if (semi === -1 && fragment.length - i <= 12) break;
    }
    out += fragment[i];
    i += 1;
  }
  return out;
};

/** Context before an element: drop a tag or surrogate half cut off by the slice. */
const leadingContext = (content: string, end: number): string => {
  let slice = content.slice(Math.max(0, end - CONTEXT_CHARS), end);
  const firstLt = slice.indexOf('<');
  const firstGt = slice.indexOf('>');
  if (firstGt >= 0 && (firstLt < 0 || firstGt < firstLt)) slice = slice.slice(firstGt + 1);
  if (/^[\uDC00-\uDFFF]/.test(slice)) slice = slice.slice(1);
  return rawText(slice);
};

const trailingContext = (content: string, start: number): string => {
  let slice = content.slice(start, start + CONTEXT_CHARS);
  if (/[\uD800-\uDBFF]$/.test(slice)) slice = slice.slice(0, -1);
  return rawText(slice);
};

/** Scripts written without spaces between words. A line break between two of their characters is layout, not text. */
const NO_SPACE_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Tibetan}\u3000-\u303F\uFF00-\uFFEF]/u;

const codePointBefore = (text: string): string => {
  const last = text.codePointAt(text.length - 1);
  if (last === undefined) return '';
  if (last >= 0xdc00 && last <= 0xdfff && text.length >= 2) {
    return String.fromCodePoint(text.codePointAt(text.length - 2)!);
  }
  return String.fromCodePoint(last);
};

/**
 * Collapse whitespace to one line. A whitespace run that holds a line break
 * between two characters of Chinese, Japanese, or Tibetan is removed (it is
 * how the XML was wrapped); any other run becomes one space. `marks` are
 * offsets into `text`, returned as offsets into the result.
 */
const collapseWhitespace = (
  text: string,
  marks: [number, number],
): { text: string; marks: [number, number] } => {
  let out = '';
  const mapped: [number, number] = [-1, -1];
  const place = (from: number, to: number, before: number, after: number) => {
    // The mention starts after a collapsed run and ends before one.
    if (mapped[0] < 0 && marks[0] >= from && marks[0] <= to) mapped[0] = after;
    if (mapped[1] < 0 && marks[1] >= from && marks[1] <= to) mapped[1] = before;
  };
  let i = 0;
  while (i < text.length) {
    if (!/\s/.test(text[i]!)) {
      place(i, i, out.length, out.length);
      out += text[i];
      i += 1;
      continue;
    }
    let j = i;
    while (j < text.length && /\s/.test(text[j]!)) j += 1;
    const run = text.slice(i, j);
    const prev = codePointBefore(out);
    const nextCode = text.codePointAt(j);
    const next = nextCode === undefined ? '' : String.fromCodePoint(nextCode);
    const layoutBreak =
      /[\n\r]/.test(run) && NO_SPACE_SCRIPT.test(prev) && NO_SPACE_SCRIPT.test(next);
    const separator = out.length === 0 || j >= text.length || layoutBreak ? '' : ' ';
    place(i, j - 1, out.length, out.length + separator.length);
    out += separator;
    i = j;
  }
  place(text.length, text.length, out.length, out.length);
  return { text: out, marks: mapped };
};

interface GraphemeSegmenter {
  segment: (text: string) => Iterable<{ segment: string }>;
}
let segmenter: GraphemeSegmenter | null | undefined;

/** User-perceived characters, so a cut never splits a surrogate pair or a Tibetan stack. */
/**
 * Text where every UTF-16 unit is a whole character: Latin and other alphabets
 * without combining marks, CJK punctuation, kana (not the combining sound
 * marks), and Han in the Basic Multilingual Plane. Most classical Chinese
 * snippets qualify, and skip the segmenter, which is slow per call.
 */
const SIMPLE_TEXT =
  /^[\t\n\r\u0020-\u02FF\u0370-\u0482\u048A-\u0590\u3000-\u3098\u309B-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]*$/;

const getSegmenter = (): GraphemeSegmenter | null => {
  if (segmenter === undefined) {
    const Segmenter = (Intl as { Segmenter?: new (l?: string, o?: object) => GraphemeSegmenter })
      .Segmenter;
    segmenter = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;
  }
  return segmenter;
};

/** The first `limit` user-perceived characters of `text`; the segmenter stops there. */
const leadingGraphemes = (text: string, limit: number): string[] => {
  if (SIMPLE_TEXT.test(text)) return text.slice(0, limit).split('');
  const parts: string[] = [];
  const iterable = getSegmenter()?.segment(text) ?? Array.from(text, (segment) => ({ segment }));
  for (const part of iterable) {
    if (parts.length >= limit) break;
    parts.push(part.segment);
  }
  return parts;
};

/**
 * The last `limit` user-perceived characters of `text`. Only a tail long enough
 * to hold them is segmented; its first segment may be part of a character cut
 * by the slice, so it is dropped unless the tail is the whole text.
 */
const trailingGraphemes = (text: string, limit: number): string[] => {
  if (SIMPLE_TEXT.test(text)) return text.slice(Math.max(0, text.length - limit)).split('');
  for (let width = limit * 4; ; width *= 2) {
    const whole = width >= text.length;
    const tail = whole ? text : text.slice(text.length - width);
    const parts = Array.from(
      getSegmenter()?.segment(tail) ?? Array.from(tail, (segment) => ({ segment })),
      (part) => part.segment,
    );
    if (!whole) parts.shift();
    if (whole || parts.length >= limit) return parts.slice(Math.max(0, parts.length - limit));
  }
};

/**
 * One line of at most SNIPPET_LIMIT characters with the mention in the middle,
 * cut only between user-perceived characters, with … where text was dropped.
 */
export const buildSnippet = (before: string, mention: string, after: string): string => {
  const collapsed = collapseWhitespace(before + mention + after, [
    before.length,
    before.length + mention.length,
  ]);
  const [markStart, markEnd] = collapsed.marks;
  const left = collapsed.text.slice(0, markStart).trimStart();
  const middle = collapsed.text.slice(markStart, Math.max(markStart, markEnd));
  const right = collapsed.text.slice(Math.max(markStart, markEnd)).trimEnd();

  // One more than fits, to know whether a side was cut.
  const mentionParts = leadingGraphemes(middle, SNIPPET_LIMIT + 1);
  if (mentionParts.length >= SNIPPET_LIMIT) {
    return `${mentionParts.slice(0, SNIPPET_LIMIT - 1).join('')}…`;
  }
  const room = SNIPPET_LIMIT - mentionParts.length;
  const leftParts = trailingGraphemes(left, room + 1);
  const rightParts = leadingGraphemes(right, room + 1);
  if (leftParts.length + rightParts.length <= room) {
    return [...leftParts, ...mentionParts, ...rightParts].join('');
  }
  let leftTake = Math.min(leftParts.length, Math.floor(room / 2));
  const rightTake = Math.min(rightParts.length, room - leftTake);
  leftTake = Math.min(leftParts.length, room - rightTake);
  const shownLeft = leftParts.slice(leftParts.length - leftTake);
  const shownRight = rightParts.slice(0, rightTake);
  const leftCut = leftTake < leftParts.length;
  const rightCut = rightTake < rightParts.length;
  if (leftCut && shownLeft.length > 0) shownLeft[0] = '…';
  if (rightCut && shownRight.length > 0) shownRight[shownRight.length - 1] = '…';
  return [...shownLeft, ...mentionParts, ...shownRight].join('');
};

const firstTextRun = (
  content: string,
  from: number,
  to: number,
): { start: number; end: number } | null => {
  let i = from;
  while (i < to) {
    if (content.startsWith('<!--', i)) {
      const end = content.indexOf('-->', i + 4);
      i = end < 0 || end >= to ? to : end + 3;
      continue;
    }
    if (content.startsWith('<![CDATA[', i)) {
      const end = content.indexOf(']]>', i + 9);
      if (end < 0 || end >= to) return null;
      const text = content.slice(i + 9, end);
      if (text.trim()) {
        const lead = text.length - text.trimStart().length;
        const trail = text.length - text.trimEnd().length;
        return { start: i + 9 + lead, end: end - trail };
      }
      i = end + 3;
      continue;
    }
    if (content[i] === '<') {
      const end = findTagEnd(content, i);
      if (end < 0 || end >= to) return null;
      i = end + 1;
      continue;
    }
    const runStart = i;
    while (i < to && content[i] !== '<') i += 1;
    const run = content.slice(runStart, i);
    if (run.trim()) {
      const lead = run.length - run.trimStart().length;
      const trail = run.length - run.trimEnd().length;
      return { start: runStart + lead, end: i - trail };
    }
  }
  return null;
};

// ---------------------------------------------------------------------------
// Scan
// ---------------------------------------------------------------------------

/**
 * Every element in `content` whose `key` attribute equals `projectKey`.
 * The range is what a find-jump highlights; `query` is what it searches for
 * again if the editor has rewritten the file. Lazy, and one pass: line numbers and
 * match counts are carried forward, not recounted from the top for each hit.
 */
export function* iterateEntityOccurrences(
  content: string,
  projectKey: string,
): Generator<EntityOccurrenceHit, void, undefined> {
  if (!projectKey || !content.includes(projectKey)) return;

  // Running line count.
  let lineOffset = 0;
  let line = 1;
  let lineStart = 0;
  const positionOf = (offset: number) => {
    if (offset < lineOffset) {
      lineOffset = 0;
      line = 1;
      lineStart = 0;
    }
    for (; lineOffset < offset && lineOffset < content.length; lineOffset += 1) {
      if (content.charCodeAt(lineOffset) === 10) {
        line += 1;
        lineStart = lineOffset + 1;
      }
    }
    return { line, column: offset - lineStart + 1 };
  };

  // Running count of each query text (`key="…"`, `key='…'`), as the jump counts them.
  const queryCounts = new Map<string, { from: number; seen: number }>();
  const matchIndexOf = (query: string, queryAt: number): number => {
    const state = queryCounts.get(query) ?? { from: 0, seen: 0 };
    queryCounts.set(query, state);
    for (;;) {
      const at = content.indexOf(query, state.from);
      if (at < 0 || at > queryAt) return state.seen;
      state.from = at + query.length;
      state.seen += 1;
      if (at === queryAt) return state.seen - 1;
    }
  };

  // Open elements and their language, for the inherited xml:lang.
  const stack: { name: string; lang: string | null }[] = [];
  const currentLang = () => stack[stack.length - 1]?.lang ?? null;

  let i = 0;
  while (i < content.length) {
    const lt = content.indexOf('<', i);
    if (lt < 0) break;
    i = lt;
    const skipped = skipSpecial(content, i);
    if (skipped != null) {
      i = skipped;
      continue;
    }
    const tagEnd = findTagEnd(content, i);
    if (tagEnd < 0) break;
    const inner = content.slice(i + 1, tagEnd);
    if (inner.startsWith('?') || inner.startsWith('!')) {
      i = tagEnd + 1;
      continue;
    }
    if (inner.startsWith('/')) {
      const name = elementLocalName(inner.slice(1).trimStart());
      const at = stack.map((entry) => entry.name).lastIndexOf(name);
      if (at >= 0) stack.length = at;
      i = tagEnd + 1;
      continue;
    }
    const localName = elementLocalName(inner);
    const selfClosing = isSelfClosing(inner);
    const lang = readXmlLang(inner) ?? currentLang();
    const keyAttr = localName ? readKeyAttribute(inner, projectKey) : null;
    if (keyAttr) {
      const bounds = elementBounds(content, tagEnd, localName, selfClosing);
      const mention = rawText(content.slice(bounds.innerStart, bounds.innerEnd));
      const textRange = mention.trim()
        ? firstTextRun(content, bounds.innerStart, bounds.innerEnd)
        : null;
      const start = textRange ? textRange.start : i;
      const end = textRange ? textRange.end : selfClosing ? bounds.elementEnd : tagEnd + 1;
      const snippet = textRange
        ? buildSnippet(
            leadingContext(content, i),
            mention,
            trailingContext(content, bounds.elementEnd),
          )
        : localName;
      const position = positionOf(start);
      yield {
        element: localName,
        snippet,
        lang,
        start,
        end,
        line: position.line,
        column: position.column,
        query: keyAttr.query,
        matchIndexInFile: matchIndexOf(keyAttr.query, i + 1 + keyAttr.offsetInTag),
      };
    }
    if (!selfClosing && localName) stack.push({ name: localName, lang });
    i = tagEnd + 1;
  }
}

/** All hits at once. The hook iterates instead, so it can yield between hits. */
export const findEntityOccurrences = (content: string, projectKey: string): EntityOccurrenceHit[] =>
  Array.from(iterateEntityOccurrences(content, projectKey));
