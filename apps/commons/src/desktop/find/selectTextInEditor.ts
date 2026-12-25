import { findEditorNodeByTeiXPath } from '../xpath/teiXPathWalker';
import {
  findLineMarkerCss,
  markWysiwygActiveFindLine,
  clearWysiwygFindLineMarkers,
} from './findLineMarkers';
import { watchForFindDismiss } from './findHighlightDismiss';
import type { ResolvedTextHit } from './resolveTextHitInXml';

const unhideNotes = (element: Element) => {
  let node: Element | null = element;
  while (node) {
    if (node.classList.contains('noteWrapper')) {
      node.classList.remove('hide');
    }
    node = node.parentElement;
  }
};

/** The editor holds U+FEFF placeholders that the XML, and so a match's offsets, do not. */
const visibleLength = (text: string) => text.replace(/\uFEFF/g, '').length;

/** Index in `text` of its `n`th character, not counting placeholders. */
const rawOffset = (text: string, n: number) => {
  let seen = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '\uFEFF' && ++seen === n) return i;
  }
  return text.length;
};

const locateCharacterRange = (
  element: Element,
  startChar: number,
  endChar: number,
): { endNode: Text; endOff: number; startNode: Text; startOff: number } | null => {
  const textSpans: { end: number; node: Text; start: number }[] = [];
  let pos = 0;

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = visibleLength(node.textContent ?? '');
      if (len > 0) {
        textSpans.push({ node: node as Text, start: pos, end: pos + len });
        pos += len;
      }
      return;
    }

    for (const child of node.childNodes) {
      walk(child);
    }
  };

  walk(element);

  // A boundary between two nodes is the start of the second for `startChar`, and the end of the
  // first for `endChar`.
  const first = textSpans.find((span) => startChar >= span.start && startChar < span.end);
  const last = textSpans.find((span) => endChar > span.start && endChar <= span.end);
  if (!first || !last) return null;

  return {
    startNode: first.node,
    startOff: rawOffset(first.node.data, startChar - first.start),
    endNode: last.node,
    endOff: rawOffset(last.node.data, endChar - last.start - 1) + 1,
  };
};

let activeFindHighlightSpans: HTMLSpanElement[] = [];

const STYLE_ELEMENT_ID = 'lw-find-highlight-styles';

const runWithoutEditorUndo = (fn: () => void) => {
  const editor = window.writer?.editor;
  if (editor?.undoManager?.ignore) {
    editor.undoManager.ignore(fn);
    return;
  }
  fn();
};

const ensureHighlightStyles = (doc: Document) => {
  if (doc.getElementById(STYLE_ELEMENT_ID)) return;

  const style = doc.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .lw-find-hit-active {
      background-color: #ffb74d;
      box-shadow: 0 0 0 1px #f57c00;
      border-radius: 1px;
    }
    ${findLineMarkerCss}
  `;
  doc.head?.appendChild(style);
};

const unwrapActiveFindHighlight = () => {
  for (const span of activeFindHighlightSpans) {
    const parent = span.parentNode;
    if (!parent) continue;

    while (span.firstChild) {
      parent.insertBefore(span.firstChild, span);
    }
    parent.removeChild(span);
    parent.normalize?.();
  }
  activeFindHighlightSpans = [];
};

/** The text nodes from `startNode` to `endNode`, leaving out notes the match only steps over. */
const textNodesBetween = (body: HTMLElement, startNode: Text, endNode: Text): Text[] => {
  const noteOf = (node: Text) => node.parentElement?.closest('[_tag="note"]') ?? null;
  const note = noteOf(startNode);
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  walker.currentNode = startNode;

  const nodes = [startNode];
  let node: Node | null = startNode;
  while (node !== endNode) {
    node = walker.nextNode();
    if (!node) break;
    if (noteOf(node as Text) === note) nodes.push(node as Text);
  }
  return nodes;
};

export const clearActiveFindHighlightInEditor = () => {
  runWithoutEditorUndo(() => {
    unwrapActiveFindHighlight();
    const body = window.writer?.editor?.getBody();
    if (body) clearWysiwygFindLineMarkers(body);
  });
};

/** Where one end of a match is in the editor. */
const locateHit = (body: HTMLElement, resolved: ResolvedTextHit) => {
  const element = findEditorNodeByTeiXPath(body, resolved.teiXPath);
  if (!element) return null;

  unhideNotes(element);
  return locateCharacterRange(element, resolved.startInElementText, resolved.endInElementText);
};

/**
 * Highlight the matched characters in WYSIWYG without polluting the undo stack. For a match that
 * crosses tags, `to` is where its last character is.
 */
export const highlightTextHitInEditor = (from: ResolvedTextHit, to = from): boolean => {
  const editor = window.writer?.editor;
  const body = editor?.getBody();
  if (!editor || !body) return false;

  // Unwrapping rejoins text nodes, so clear the old highlight before locating the new one.
  runWithoutEditorUndo(unwrapActiveFindHighlight);

  const first = locateHit(body, from);
  const last = to === from ? first : locateHit(body, to);
  if (!first || !last) return false;

  runWithoutEditorUndo(() => {
    const doc = body.ownerDocument;
    ensureHighlightStyles(doc);

    for (const node of textNodesBetween(body, first.startNode, last.endNode)) {
      const startOff = node === first.startNode ? first.startOff : 0;
      const endOff = node === last.endNode ? last.endOff : node.length;
      if (endOff <= startOff) continue;

      const matchNode = startOff > 0 ? node.splitText(startOff) : node;
      if (endOff - startOff < matchNode.length) matchNode.splitText(endOff - startOff);

      const span = doc.createElement('span');
      span.className = 'lw-find-hit-active';
      span.setAttribute('data-lw-find-active', '1');
      matchNode.parentNode?.insertBefore(span, matchNode);
      span.appendChild(matchNode);
      activeFindHighlightSpans.push(span);
    }

    const [firstSpan] = activeFindHighlightSpans;
    if (firstSpan) markWysiwygActiveFindLine(body, firstSpan);
    watchForFindDismiss(clearActiveFindHighlightInEditor);
  });

  return activeFindHighlightSpans.length > 0;
};

/** Patch matched text in the WYSIWYG editor without reloading the whole document. */
export const replaceTextHitInEditor = (resolved: ResolvedTextHit, replacement: string): boolean => {
  const editor = window.writer?.editor;
  if (!editor) return false;

  const body = editor.getBody();
  if (!body) return false;

  const element = findEditorNodeByTeiXPath(body, resolved.teiXPath);
  if (!element) return false;

  unhideNotes(element);

  const range = locateCharacterRange(
    element,
    resolved.startInElementText,
    resolved.endInElementText,
  );
  if (!range) return false;

  if (range.startNode !== range.endNode) return false;

  const text = range.startNode.textContent ?? '';
  const nextText = text.slice(0, range.startOff) + replacement + text.slice(range.endOff);

  // Bookend with transact so TinyMCE records one undo step for the text change.
  if (typeof editor.undoManager.transact === 'function') {
    editor.undoManager.transact(() => {
      range.startNode.textContent = nextText;
      editor.nodeChanged();
    });
  } else {
    editor.undoManager.add();
    range.startNode.textContent = nextText;
    editor.nodeChanged();
    editor.undoManager.add();
  }
  editor.focus();
  return true;
};

export const undoWysiwygEditor = (): boolean => {
  const editor = window.writer?.editor;
  if (!editor?.undoManager.hasUndo()) return false;

  editor.focus();
  editor.undoManager.undo();
  return true;
};

export const redoWysiwygEditor = (): boolean => {
  const editor = window.writer?.editor;
  const hasRedo = editor?.undoManager.hasRedo() ?? false;

  if (!editor || !hasRedo) {
    return false;
  }

  editor.focus();
  editor.undoManager.redo();

  return true;
};

/** Scroll to a resolved hit without changing the editor text selection. */
export const scrollToTextHitInEditor = (resolved: ResolvedTextHit): boolean => {
  if (!window.writer?.editor) return false;

  const body = window.writer.editor.getBody();
  if (!body) return false;

  const element = findEditorNodeByTeiXPath(body, resolved.teiXPath);
  if (!element) return false;

  unhideNotes(element);

  const range = locateCharacterRange(
    element,
    resolved.startInElementText,
    resolved.endInElementText,
  );

  const scrollEl = range?.startNode.parentElement ?? element;
  scrollEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return true;
};
