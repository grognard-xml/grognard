/**
 * Lets the Visual editor drop the Find highlighting: Esc, or any edit. The search and its
 * results stay in the Find panel, so choosing a result highlights it again.
 */

const HIT_SELECTOR =
  '.lw-find-hit, .lw-find-hit-active, .lw-find-hit-line, .lw-find-hit-line-active';
const SPAN_SELECTOR = 'span.lw-find-hit, span.lw-find-hit-active';

interface Point {
  node: Node;
  offset: number;
}

const isJoinable = (node: Node) =>
  node.nodeType === Node.TEXT_NODE || (node as Element).matches?.(SPAN_SELECTOR);

/**
 * Note where a caret in text sits, in a way that survives the highlight spans being removed and
 * the text on either side being joined back into one node.
 */
const remember = (node: Node, offset: number): (() => Point) => {
  if (node.nodeType !== Node.TEXT_NODE) return () => ({ node, offset });

  let current: Node = node;
  if (current.parentElement?.matches(SPAN_SELECTOR)) current = current.parentElement;
  const parent = current.parentNode!;

  let textOffset = offset;
  let before = current.previousSibling;
  while (before && isJoinable(before)) {
    textOffset += before.textContent?.length ?? 0;
    before = before.previousSibling;
  }

  return () => {
    const joined = before ? before.nextSibling : parent.firstChild;
    return joined ? { node: joined, offset: textOffset } : { node, offset };
  };
};

/** Run `clear`, which unwraps highlight spans, without moving the caret or the selection. */
export const keepingSelection = (doc: Document, clear: () => void) => {
  const selection = doc.getSelection();
  const { anchorNode, focusNode } = selection ?? {};
  if (!selection || !anchorNode || !focusNode) {
    clear();
    return;
  }

  const anchor = remember(anchorNode, selection.anchorOffset);
  const focus = remember(focusNode, selection.focusOffset);
  clear();
  const from = anchor();
  const to = focus();
  selection.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
};

const watched = new WeakSet<object>();

/** Start listening on the current editor. Safe to call every time something is highlighted. */
export const watchForFindDismiss = (clear: () => void) => {
  const writer = window.writer;
  const editor = writer?.editor;
  if (!editor?.on || watched.has(editor)) return;
  watched.add(editor);

  const dismiss = (): boolean => {
    const body = editor.getBody();
    if (!body?.querySelector(HIT_SELECTOR)) return false;
    keepingSelection(body.ownerDocument, clear);
    return true;
  };

  editor.on('keydown', (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing) return;
    if (dismiss()) event.preventDefault();
  });
  // Not while an input method is composing: rejoining text would break the composition.
  editor.on('input', (event) => {
    if (!(event as unknown as InputEvent).isComposing) dismiss();
  });
  editor.on('compositionend Undo Redo', () => {
    dismiss();
  });
  for (const name of ['tagAdded', 'tagEdited', 'contentChanged']) {
    writer.event(name).subscribe(() => {
      if (window.writer?.editor === editor) dismiss();
    });
  }
};
