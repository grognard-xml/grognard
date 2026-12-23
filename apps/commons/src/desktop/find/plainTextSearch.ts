/**
 * Search of a document's text as it reads, ignoring tags, for Find in the Visual editor.
 *
 * The XML is reduced to strings of text, each character remembering where it came from, so a match
 * maps back to a range of the XML. Nothing is stored: the strings are rebuilt for each search.
 */

/** A stretch of text a match may not leave. */
export interface PlainRun {
  /** Offset in the XML just past each character of `text`. */
  ends: number[];
  /** Offset in the XML where each character of `text` begins. */
  starts: number[];
  text: string;
}

/** A match never crosses the edge of one of these. */
const BLOCK_TAGS = new Set(
  'ab back body byline cell closer div figure front head item l lg list opener p row sp table text titlePage trailer'.split(
    ' ',
  ),
);
/** Commentary: searched on its own, and skipped over in the text around it. */
const ASIDE_TAGS = new Set(['note']);
const HIDDEN_TAGS = new Set(['teiHeader', 'header']);

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u;
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  quot: '"',
};

/** Sticky, so it reads at one offset without copying the rest of the document. */
const SPACE = /\s+/y;

const findTagEnd = (content: string, tagStart: number) => {
  let quote: string | null = null;
  for (let i = tagStart + 1; i < content.length; i++) {
    const ch = content[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
};

const decodeEntity = (name: string): string | null => {
  if (name[0] !== '#') return NAMED_ENTITIES[name] ?? null;
  const code = name[1] === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
  return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : null;
};

export const extractPlainRuns = (content: string): PlainRun[] => {
  const runs: PlainRun[] = [];
  const newRun = (): PlainRun => ({ text: '', starts: [], ends: [] });
  const finish = (run: PlainRun) => {
    if (run.text) runs.push(run);
  };
  /** The text being built, then one entry for each open note. */
  const open: PlainRun[] = [newRun()];
  /** Whitespace with a line break in it, held until the next character shows whether it counts. */
  let gap: { end: number; start: number } | null = null;
  let hiddenDepth = 0;

  const push = (chars: string, start: number, end: number) => {
    const run = open[open.length - 1]!;
    run.text += chars;
    // One entry for each UTF-16 unit, so a rare character written as two has two.
    run.starts.push(...new Array<number>(chars.length).fill(start));
    run.ends.push(...new Array<number>(chars.length).fill(end));
  };

  const add = (chars: string, start: number, end: number) => {
    if (hiddenDepth > 0) return;
    if (gap) {
      const before = open[open.length - 1]!.text.slice(-1);
      // Line breaks between Chinese or Japanese characters are layout, not text.
      if (before && !CJK.test(before) && !CJK.test(chars)) push(' ', gap.start, gap.end);
      gap = null;
    }
    push(chars, start, end);
  };

  const addText = (from: number, to: number, literal = false) => {
    let i = from;
    while (i < to) {
      SPACE.lastIndex = i;
      const space = SPACE.exec(content)?.[0];
      if (space?.includes('\n')) {
        gap = { start: i, end: i + space.length };
        i += space.length;
        continue;
      }
      if (content[i] === '&' && !literal) {
        const semi = content.indexOf(';', i + 1);
        const decoded =
          semi !== -1 && semi < to && semi - i <= 12
            ? decodeEntity(content.slice(i + 1, semi))
            : null;
        if (decoded !== null) {
          add(decoded, i, semi + 1);
          i = semi + 1;
          continue;
        }
      }
      const char = String.fromCodePoint(content.codePointAt(i)!);
      add(char, i, i + char.length);
      i += char.length;
    }
  };

  const breakRun = () => {
    finish(open[open.length - 1]!);
    open[open.length - 1] = newRun();
    gap = null;
  };

  let i = 0;
  while (i < content.length) {
    if (content[i] !== '<') {
      const next = content.indexOf('<', i);
      const end = next === -1 ? content.length : next;
      addText(i, end);
      i = end;
      continue;
    }

    if (content.startsWith('<!--', i)) {
      const close = content.indexOf('-->', i + 4);
      i = close === -1 ? content.length : close + 3;
      continue;
    }
    if (content.startsWith('<![CDATA[', i)) {
      const close = content.indexOf(']]>', i + 9);
      addText(i + 9, close === -1 ? content.length : close, true);
      i = close === -1 ? content.length : close + 3;
      continue;
    }

    const tagEnd = findTagEnd(content, i);
    if (tagEnd === -1) break;
    const inner = content.slice(i + 1, tagEnd);
    const match = /^(\/?)([\w:.-]+)/.exec(inner);
    if (match) {
      const [, slash, name = ''] = match;
      const selfClosing = inner.endsWith('/');
      if (HIDDEN_TAGS.has(name)) {
        if (!selfClosing) hiddenDepth += slash ? -1 : 1;
      } else if (ASIDE_TAGS.has(name)) {
        if (selfClosing) {
          // An empty note holds nothing to search or skip.
        } else if (!slash) {
          open.push(newRun());
          gap = null;
        } else if (open.length > 1) {
          finish(open.pop()!);
          gap = null;
        }
      } else if (BLOCK_TAGS.has(name)) {
        breakRun();
      } else if (name === 'g' && selfClosing) {
        // A glyph with no character of its own still stands between its neighbours.
        add('\uFFFC', i, tagEnd + 1);
      }
    }
    i = tagEnd + 1;
  }

  while (open.length > 0) finish(open.pop()!);
  return runs;
};
