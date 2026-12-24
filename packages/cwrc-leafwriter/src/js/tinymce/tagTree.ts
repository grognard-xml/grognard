/**
 * Moving through the tag tree from the keyboard: which tag the selection stands for, and the
 * tags around and inside it. A "tag" is whatever `isTag` accepts; the editor's own wrapper
 * elements are passed through.
 */

type IsTag = (node: Node) => node is Element;

const visibleText = (text: string) => text.replace(/[\uFEFF\u200B]/g, '');

/** The closest tag that is `node` or holds it, below `root`. */
export const enclosingTag = (node: Node | null, root: Node, isTag: IsTag): Element | null => {
  let current = node;
  while (current && current !== root) {
    if (isTag(current)) return current;
    current = current.parentNode;
  }
  return null;
};

/** The first tag inside `element`, in reading order. */
export const firstChildTag = (element: Element, isTag: IsTag): Element | null => {
  for (const child of Array.from(element.children)) {
    if (isTag(child)) return child;
    const inner = firstChildTag(child, isTag);
    if (inner) return inner;
  }
  return null;
};

/**
 * The tag a selection stands for as a whole: the node selected from outside (the location bar
 * does this), or one whose entire text is selected. Null for a caret or a partial selection.
 */
export const selectedTag = (range: Range, root: Node, isTag: IsTag): Element | null => {
  if (range.collapsed) return null;
  const { startContainer, startOffset, endContainer, endOffset } = range;
  if (startContainer === endContainer && endOffset === startOffset + 1) {
    const only = startContainer.childNodes[startOffset];
    if (only && isTag(only)) return only;
  }
  const tag = enclosingTag(range.commonAncestorContainer, root, isTag);
  if (!tag) return null;
  const selected = visibleText(range.toString());
  return selected.length > 0 && selected === visibleText(tag.textContent ?? '') ? tag : null;
};

/** Alt+Shift+↑/↓ (Windows, Linux) or Ctrl+Option+↑/↓ (Mac). Down goes out, up goes in. */
export const tagTreeStep = (event: KeyboardEvent, isMac: boolean): 'out' | 'in' | null => {
  if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return null;
  if (event.isComposing || event.metaKey) return null;
  const chord = isMac
    ? event.ctrlKey && event.altKey && !event.shiftKey
    : event.altKey && event.shiftKey && !event.ctrlKey;
  if (!chord) return null;
  return event.code === 'ArrowDown' ? 'out' : 'in';
};
