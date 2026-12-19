import { findGlyphToDelete } from './glyphAtCaret';

const build = () => {
  document.body.innerHTML =
    '<p id="p">ab<span id="g" _tag="g" type="glyph" contenteditable="false">\uFEFF</span>cd</p>';
  const p = document.getElementById('p')!;
  const g = document.getElementById('g')!;
  return { p, g, before: p.firstChild as Text, after: p.lastChild as Text };
};
const caret = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  return range;
};

describe('findGlyphToDelete', () => {
  it('Backspace right after a glyph removes it, but not from further away', () => {
    const { g, after } = build();
    expect(findGlyphToDelete(caret(after, 0), 'backward')).toBe(g);
    expect(findGlyphToDelete(caret(after, 1), 'backward')).toBeNull();
  });
  it('Delete right before a glyph removes it', () => {
    const { g, before } = build();
    expect(findGlyphToDelete(caret(before, 2), 'forward')).toBe(g);
    expect(findGlyphToDelete(caret(before, 1), 'forward')).toBeNull();
  });
  it('works with the caret placed between nodes', () => {
    const { p, g } = build();
    expect(findGlyphToDelete(caret(p, 1), 'forward')).toBe(g);
    expect(findGlyphToDelete(caret(p, 1), 'backward')).toBeNull();
    expect(findGlyphToDelete(caret(p, 2), 'backward')).toBe(g);
    expect(findGlyphToDelete(caret(p, 2), 'forward')).toBeNull();
  });
  it('passes over a zero-width placeholder beside the glyph', () => {
    const { g, after } = build();
    after.data = '\uFEFFcd';
    expect(findGlyphToDelete(caret(after, 1), 'backward')).toBe(g);
  });
  it('removes a selected glyph', () => {
    const { p, g } = build();
    const range = document.createRange();
    range.setStart(p, 1);
    range.setEnd(p, 2);
    expect(findGlyphToDelete(range, 'backward')).toBe(g);
  });
  it('ignores an ordinary tag', () => {
    document.body.innerHTML = '<p id="p">ab<span _tag="seg">x</span>cd</p>';
    const p = document.getElementById('p')!;
    expect(findGlyphToDelete(caret(p.lastChild!, 0), 'backward')).toBeNull();
  });
});
