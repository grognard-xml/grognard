import {
  boundaryArrowAction,
  caretAtEndOfTag,
  caretBesideTagEnd,
  caretFromSelection,
  deleteFirstVisibleGrapheme,
  ensureOutsideText,
  insideStartText,
  insertAt,
  placeTypedText,
  pullCompositionInside,
  relocateCompositionOutside,
  stepPastOutsideCaret,
  tagEdgeText,
  type InsideStartSnapshot,
  type OutsideInsertSnapshot,
  tagEndingAt,
  isOnEdgeCharacter,
} from './tagBoundaryInput';

const host = (html: string): HTMLElement => {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
};

describe('insideStartText', () => {
  it('finds offset 0 of an inline tag and ignores a paragraph', () => {
    const root = host('<span _tag="persName">Jean</span>');
    const text = root.querySelector('span')!.firstChild as Text;
    expect(insideStartText(text, 0)).toBe(text);
    expect(insideStartText(text, 1)).toBeNull();

    const block = host('<div _tag="p">Jean</div>');
    const blockText = block.querySelector('div')!.firstChild as Text;
    expect(insideStartText(blockText, 0)).toBeNull();
  });

  it('treats a combined entity div as an inline edge', () => {
    const root = host('<div _tag="p" _entity="true">Jean</div>');
    const text = root.querySelector('div')!.firstChild as Text;
    expect(insideStartText(text, 0)).toBe(text);
  });
});

describe('caretAtEndOfTag', () => {
  it("is true only at the end of the tag's own content", () => {
    const root = host('<span _tag="persName">Jean<em>x</em></span>');
    const tag = root.querySelector('span')!;
    const jean = tag.firstChild as Text;
    const nested = tag.querySelector('em')!.firstChild as Text;

    expect(caretAtEndOfTag(tag, jean, jean.length)).toBe(false);
    expect(caretAtEndOfTag(tag, jean, 0)).toBe(false);
    expect(caretAtEndOfTag(tag, nested, nested.length)).toBe(true);
  });
});

describe('deleteFirstVisibleGrapheme', () => {
  const after = (data: string) => {
    const text = document.createTextNode(data);
    const deleted = deleteFirstVisibleGrapheme(text);
    return { deleted, data: text.data };
  };

  it('deletes one character and keeps a surrogate pair intact', () => {
    expect(after('Jean')).toEqual({ deleted: true, data: 'ean' });
    expect(after('𠀀子')).toEqual({ deleted: true, data: '子' });
  });

  it('leaves a one-character tag alone and skips a leading word-joiner', () => {
    expect(after('子')).toEqual({ deleted: false, data: '子' });
    expect(after('\uFEFFJean')).toEqual({ deleted: true, data: '\uFEFFean' });
    expect(after('\u200B子')).toEqual({ deleted: false, data: '\u200B子' });
    expect(after('子\uFEFF')).toEqual({ deleted: false, data: '子\uFEFF' });
  });

  it('deletes a character with its variation selector, leaving no orphan', () => {
    expect(after('渚\u{E0100}乙丙')).toEqual({ deleted: true, data: '乙丙' });
    expect(after('渚\uFE00乙')).toEqual({ deleted: true, data: '乙' });
  });

  it('leaves a lone character with a variation selector alone', () => {
    expect(after('渚\u{E0100}')).toEqual({ deleted: false, data: '渚\u{E0100}' });
  });

  it('deletes a whole Tibetan stack', () => {
    expect(after('\u0F40\u0FB1\u0F72\u0F42')).toEqual({ deleted: true, data: '\u0F42' });
  });

  it('deletes a letter with its accent, a flag and a joined emoji as one character', () => {
    expect(after('e\u0301x')).toEqual({ deleted: true, data: 'x' });
    expect(after('\u{1F1EB}\u{1F1F7}\u{1F1E9}\u{1F1EA}')).toEqual({
      deleted: true,
      data: '\u{1F1E9}\u{1F1EA}',
    });
    expect(after('👨\u200D👩\u200D👧x')).toEqual({ deleted: true, data: 'x' });
  });

  it('does nothing to an empty node', () => {
    expect(after('')).toEqual({ deleted: false, data: '' });
    expect(after('\uFEFF')).toEqual({ deleted: false, data: '\uFEFF' });
  });

  describe('without Intl.Segmenter', () => {
    const original = Intl.Segmenter;
    beforeEach(() => {
      (Intl as unknown as { Segmenter?: unknown }).Segmenter = undefined;
      delete (Intl as unknown as { Segmenter?: unknown }).Segmenter;
    });
    afterEach(() => {
      (Intl as unknown as { Segmenter?: unknown }).Segmenter = original;
    });

    it('falls back to one code point', () => {
      expect(after('Jean')).toEqual({ deleted: true, data: 'ean' });
      expect(after('𠀀子')).toEqual({ deleted: true, data: '子' });
      expect(after('子')).toEqual({ deleted: false, data: '子' });
    });
  });
});

describe('insert and caret helpers', () => {
  it('inserts outside a tag and creates a missing text node', () => {
    const root = host('ab<span _tag="persName">Jean</span>');
    const tag = root.querySelector('span')!;
    const before = tag.previousSibling as Text;
    const next = insertAt({ node: before, offset: before.length }, '子');
    expect(before.data).toBe('ab子');
    expect(next.offset).toBe(3);

    const after = ensureOutsideText(tag, 'after', document);
    expect(after.data).toBe('');
    expect(tag.nextSibling).toBe(after);
  });

  it('reads a caret that sits between element children', () => {
    const root = host('ab<span _tag="persName">Jean</span>cd');
    const atAfter = caretFromSelection(root, 2);
    expect(atAfter?.node.data).toBe('cd');
    expect(atAfter?.offset).toBe(0);

    const atBefore = caretFromSelection(root, 1);
    expect(atBefore?.node.data).toBe('ab');
    expect(atBefore?.offset).toBe(2);
  });

  it('finds the edge text TinyMCE would insert into', () => {
    const root = host('<span _tag="persName">Jean</span>');
    const tag = root.querySelector('span')!;
    expect(tagEdgeText(tag, 'after')?.data).toBe('Jean');
    expect(tagEdgeText(tag, 'before')?.data).toBe('Jean');
  });
});

describe('IME relocation', () => {
  const outsideSnap = (
    root: HTMLElement,
    side: 'before' | 'after',
    lengths: { outside: number; inside: number },
  ): OutsideInsertSnapshot => {
    const tag = root.querySelector('span')!;
    const outside = (side === 'after' ? tag.nextSibling : tag.previousSibling) as Text;
    return {
      kind: 'outside',
      outside,
      offset: side === 'after' ? 0 : outside.length,
      side,
      tag,
      insideEdge: tag.firstChild as Text,
      outsideLength: lengths.outside,
      insideLength: lengths.inside,
    };
  };

  it('leaves a commit that already landed outside the tag', () => {
    const root = host('<span _tag="persName">Jean</span>子cd');
    const snap = outsideSnap(root, 'after', { outside: 2, inside: 4 });
    const caret = relocateCompositionOutside('子', snap);
    expect(caret?.node.data).toBe('子cd');
    expect(caret?.offset).toBe(1);
    expect(root.querySelector('span')!.textContent).toBe('Jean');
  });

  it('moves a commit that grew the end of the tag', () => {
    const root = host('ab<span _tag="persName">Jean子</span>cd');
    const snap = outsideSnap(root, 'after', { outside: 2, inside: 4 });
    // The outside node in this fixture is "cd", and the caret offset for
    // "after" is 0. The snapshot offset must be 0, which outsideSnap sets.
    snap.offset = 0;
    const caret = relocateCompositionOutside('子', snap);
    expect(root.querySelector('span')!.textContent).toBe('Jean');
    expect(caret?.node.data).toBe('子cd');
    expect(caret?.offset).toBe(1);
  });

  it('does not steal a character that was already in the tag', () => {
    const root = host('ab<span _tag="persName">子</span>cd');
    const snap = outsideSnap(root, 'after', { outside: 2, inside: 1 });
    expect(relocateCompositionOutside('子', snap)).toBeNull();
    expect(root.querySelector('span')!.textContent).toBe('子');
    expect((root.querySelector('span')!.nextSibling as Text).data).toBe('cd');
  });

  it('pulls a commit from the previous text node back inside the tag', () => {
    const root = host('王子<span _tag="persName">Jean</span>');
    const tag = root.querySelector('span')!;
    const inside = tag.firstChild as Text;
    const previous = tag.previousSibling as Text;
    const snap: InsideStartSnapshot = {
      kind: 'inside-start',
      inside,
      previous,
      insideLength: 4,
      previousLength: 1,
    };
    const caret = pullCompositionInside('子', snap);
    expect(previous.data).toBe('王');
    expect(inside.data).toBe('子Jean');
    expect(caret?.offset).toBe(1);
  });

  it('inserts once, and does not insert again when the character is already there', () => {
    const root = host('ab<span _tag="persName">Jean</span>cd');
    const tag = root.querySelector('span')!;
    const outside = tag.nextSibling as Text;
    const inside = tag.firstChild as Text;
    const snap: OutsideInsertSnapshot = {
      kind: 'outside',
      outside,
      offset: 0,
      side: 'after',
      tag,
      insideEdge: inside,
      outsideLength: outside.length,
      insideLength: inside.length,
    };

    const typed = placeTypedText('子', snap, document);
    expect(typed?.node.data).toBe('子cd');
    expect(root.querySelector('span')!.textContent).toBe('Jean');

    const already: OutsideInsertSnapshot = {
      ...snap,
      offset: 0,
      outsideLength: 2,
      insideLength: 4,
    };
    const again = placeTypedText('子', already, document);
    expect(again?.offset).toBe(1);
    expect(outside.data).toBe('子cd');
  });
});

describe('boundaryArrowAction', () => {
  const inline = (el: Element) => el.getAttribute('_tag') !== 'p';

  it('steps into the next inline segment, and back out', () => {
    const root = host('用之是也。<span _tag="quote">秦曰了</span>');
    const before = root.firstChild as Text;
    const tag = root.querySelector('span')!;
    const inside = tag.firstChild as Text;

    expect(
      boundaryArrowAction({
        direction: 'forward',
        external: true,
        side: 'before',
        boundaryTag: tag,
        container: before,
        offset: before.length,
        isInlineEdge: inline,
      }),
    ).toBe('enter-start');

    expect(
      boundaryArrowAction({
        direction: 'backward',
        external: false,
        side: null,
        boundaryTag: null,
        container: inside,
        offset: 0,
        isInlineEdge: inline,
      }),
    ).toBe('leave-to-before');

    expect(
      boundaryArrowAction({
        direction: 'forward',
        external: false,
        side: null,
        boundaryTag: null,
        container: inside,
        offset: 0,
        isInlineEdge: inline,
      }),
    ).toBeNull();
  });

  it('does not invent a second position on a paragraph', () => {
    const root = host('<div _tag="p">用之是也。</div>');
    const paragraph = root.querySelector('div')!;
    const text = paragraph.firstChild as Text;
    expect(
      boundaryArrowAction({
        direction: 'forward',
        external: true,
        side: 'before',
        boundaryTag: paragraph,
        container: text,
        offset: text.length,
        isInlineEdge: inline,
      }),
    ).toBeNull();
  });

  it('steps out of the end of a segment into the following text', () => {
    const root = host('<span _tag="quote">秦曰了</span>今江東');
    const tag = root.querySelector('span')!;
    const inside = tag.firstChild as Text;
    expect(
      boundaryArrowAction({
        direction: 'forward',
        external: false,
        side: null,
        boundaryTag: null,
        container: inside,
        offset: inside.length,
        isInlineEdge: inline,
      }),
    ).toBe('leave-to-after');
  });
});

describe('caret beside the end of a tag', () => {
  const inline = (el: Element) => el.getAttribute('_tag') !== 'p';

  it('treats the end of the tag and the text just after it as the same pixel', () => {
    const root = host('<span _tag="seg">杻陽之山</span>，<span _tag="seg">下</span>');
    const tag = root.querySelector('span')!;
    const inside = tag.firstChild as Text;
    const after = tag.nextSibling as Text;
    const next = root.querySelectorAll('span')[1]!;

    expect(caretBesideTagEnd(tag, after, inside, inside.length, inline)).toBe(true);
    expect(caretBesideTagEnd(tag, after, after, 0, inline)).toBe(true);
    expect(caretBesideTagEnd(tag, after, after, 1, inline)).toBe(false);
    expect(caretBesideTagEnd(tag, after, inside, 1, inline)).toBe(false);
    expect(caretBesideTagEnd(tag, after, next.firstChild as Text, 0, inline)).toBe(false);
  });

  it('treats the first character of the next tag as the same pixel when nothing is between them', () => {
    const root = host('<span _tag="seg">山</span><span _tag="note">注</span>');
    const tag = root.querySelector('span')!;
    const next = root.querySelectorAll('span')[1]!;
    expect(caretBesideTagEnd(tag, null, next.firstChild as Text, 0, inline)).toBe(true);
  });

  it('steps from the outside caret into the following text, or into the next tag', () => {
    const root = host('<span _tag="seg">山</span>，');
    const after = root.querySelector('span')!.nextSibling as Text;
    const intoText = stepPastOutsideCaret(after, document, inline);
    expect(intoText.caret.offset).toBe(1);
    expect(intoText.enterTag).toBeNull();

    const pair = host('<span _tag="seg">山</span><span _tag="note">注</span>');
    const gap = document.createTextNode('');
    const first = pair.querySelector('span')!;
    first.parentNode!.insertBefore(gap, first.nextSibling);
    const intoTag = stepPastOutsideCaret(gap, document, inline);
    expect(intoTag.enterTag).toBe(pair.querySelectorAll('span')[1]);
    expect(intoTag.caret.offset).toBe(0);
    expect(intoTag.caret.node.parentElement).toBe(intoTag.enterTag);
  });
});

describe('tagEndingAt', () => {
  const isInline = (el: Element) => el.hasAttribute('_tag') && el.tagName === 'SPAN';
  const setup = (html: string) => {
    document.body.innerHTML = `<p _tag="p">${html}</p>`;
    return (id: string) => document.getElementById(id)!;
  };

  it('finds the tag a caret is at the end of, and nothing elsewhere in it', () => {
    const el = setup('a<span _tag="seg" id="seg">bc</span>d');
    const text = el('seg').firstChild!;

    expect(tagEndingAt(text, 2, isInline)).toBe(el('seg'));
    expect(tagEndingAt(text, 1, isInline)).toBeNull();
    expect(tagEndingAt(text, 0, isInline)).toBeNull();
  });

  it('takes the outermost of the tags that end together', () => {
    const el = setup('<span _tag="seg" id="outer">a<span _tag="term" id="inner">b</span></span>c');

    expect(tagEndingAt(el('inner').firstChild!, 1, isInline)).toBe(el('outer'));
  });

  it('stays with the inner tag when the outer one goes on', () => {
    const el = setup('<span _tag="seg"><span _tag="term" id="inner">b</span>c</span>');

    expect(tagEndingAt(el('inner').firstChild!, 1, isInline)).toBe(el('inner'));
  });
});

describe('isOnEdgeCharacter', () => {
  it('tells a click on the first or last character from one beyond it', () => {
    document.body.innerHTML = '<span id="seg">甲乙</span>';
    const measured: [number, number][] = [];
    const createRange = document.createRange.bind(document);
    jest.spyOn(document, 'createRange').mockImplementation(() => {
      const range = createRange();
      range.getClientRects = () => {
        measured.push([range.startOffset, range.endOffset]);
        return [{ left: 20, right: 40, top: 0, bottom: 20, height: 20 }] as unknown as DOMRectList;
      };
      return range;
    });
    const tag = document.getElementById('seg')!;

    expect(isOnEdgeCharacter(tag, 'after', 35, 10)).toBe(true);
    expect(isOnEdgeCharacter(tag, 'after', 45, 10)).toBe(false);
    expect(isOnEdgeCharacter(tag, 'after', 35, 50)).toBe(false);
    expect(measured[0]).toEqual([1, 2]);

    expect(isOnEdgeCharacter(tag, 'before', 35, 10)).toBe(true);
    expect(isOnEdgeCharacter(tag, 'before', 15, 10)).toBe(false);
    expect(measured[measured.length - 1]).toEqual([0, 1]);
    jest.restoreAllMocks();
  });
});
