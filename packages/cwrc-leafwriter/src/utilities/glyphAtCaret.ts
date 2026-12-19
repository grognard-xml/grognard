const isGlyphElement = (node: Node | null | undefined): node is Element => {
  if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as Element;
  const tag = el.getAttribute('_tag');
  return (tag === 'g' || tag === 'graphic') && el.getAttribute('type') === 'glyph';
};

const isEmptyText = (node: Node): boolean =>
  node.nodeType === Node.TEXT_NODE && /^[\uFEFF\u200B]*$/.test((node as Text).data);

/** The nearest neighbour in `direction`, passing over empty or zero-width text. */
const neighbour = (node: Node | null, direction: 'backward' | 'forward'): Node | null => {
  let current = node;
  while (current && isEmptyText(current)) {
    current = direction === 'backward' ? current.previousSibling : current.nextSibling;
  }
  return current;
};

/**
 * The glyph a Backspace (`backward`) or Delete (`forward`) should remove: one that is itself
 * selected, or the one directly beside a collapsed caret. Null when there is none, so the key
 * falls through to its normal behaviour.
 */
export const findGlyphToDelete = (
  range: Range,
  direction: 'backward' | 'forward',
): Element | null => {
  const { startContainer, startOffset, endContainer, endOffset } = range;

  if (!range.collapsed) {
    if (startContainer === endContainer && endOffset - startOffset === 1) {
      const selected = startContainer.childNodes[startOffset];
      if (isGlyphElement(selected)) return selected;
    }
    return null;
  }

  if (startContainer.nodeType === Node.TEXT_NODE) {
    const text = startContainer as Text;
    const before = text.data.slice(0, startOffset);
    const after = text.data.slice(startOffset);
    const prefix = direction === 'backward' ? before : after;
    if (!/^[\uFEFF\u200B]*$/.test(prefix)) return null;
    const next = neighbour(
      direction === 'backward' ? text.previousSibling : text.nextSibling,
      direction,
    );
    return isGlyphElement(next) ? next : null;
  }

  const children = startContainer.childNodes;
  const next = neighbour(
    (direction === 'backward' ? children[startOffset - 1] : children[startOffset]) ?? null,
    direction,
  );
  return isGlyphElement(next) ? next : null;
};
