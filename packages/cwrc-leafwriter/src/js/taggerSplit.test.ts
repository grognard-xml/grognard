import Tagger from './tagger';

const setup = (html: string, offset: number) => {
  document.body.innerHTML = `<div id="body">${html}</div>`;
  const body = document.getElementById('body')!;
  const text = document.getElementById('dom_s')!.firstChild as Text;
  const rng = document.createRange();
  rng.setStart(text, offset);
  rng.collapse(true);
  let n = 100;
  const writer: any = {
    editor: {
      getBody: () => body,
      selection: { getRng: () => rng, setCursorLocation: jest.fn() },
      undoManager: { add: jest.fn() },
    },
    getUniqueId: (prefix: string) => `${prefix}${n++}`,
    event: () => ({ publish: jest.fn() }),
  };
  writer.tagger = new (Tagger as any)(writer);
  return { body, writer };
};

describe('Tagger.splitTag', () => {
  it('gives both halves the original attributes, with fresh editor ids', () => {
    const seg = document.createElement('span');
    seg.setAttribute('_tag', 'seg');
    seg.setAttribute('id', 'dom_s');
    seg.setAttribute('xml:id', 'seg1');
    seg.setAttribute('_attributes', JSON.stringify({ 'xml:id': 'seg1', corresp: '#lem1' }));
    seg.textContent = 'abcdef';
    const { body, writer } = setup(seg.outerHTML, 3);

    writer.tagger.splitTag();

    const segs = Array.from(body.querySelectorAll('[_tag="seg"]'));
    expect(segs.map((el) => el.textContent!.replace(/\uFEFF/g, ''))).toEqual(['abc', 'def']);
    for (const el of segs) {
      expect(writer.tagger.getAttributesForTag(el)).toEqual({
        'xml:id': 'seg1',
        corresp: '#lem1',
      });
      expect(el.getAttribute('xml:id')).toBe('seg1');
    }
    expect(new Set(segs.map((el) => el.id)).size).toBe(2);
    expect(segs.map((el) => el.id)).not.toContain('dom_s');
  });

  it.each([
    ['end', 6, 'abcdef', ''],
    ['start', 0, '', 'abcdef'],
  ])('keeps a caret target when the tag is split at its %s', (_, offset, first, second) => {
    const seg = document.createElement('span');
    seg.setAttribute('_tag', 'seg');
    seg.setAttribute('id', 'dom_s');
    seg.setAttribute('_attributes', '{}');
    seg.textContent = 'abcdef';
    const { body, writer } = setup(seg.outerHTML, offset);

    writer.tagger.splitTag();

    const halves = Array.from(body.querySelectorAll('[_tag="seg"]')).map((el) =>
      el.textContent!.replace(/\uFEFF/g, ''),
    );
    expect(halves.map((t) => t!.replace('\uFEFF', ''))).toEqual([first, second]);
    const [location] = writer.editor.selection.setCursorLocation.mock.calls.at(-1);
    expect(location.data.length).toBeGreaterThan(0);
  });

  const tag = (name: string, id: string, inner: string) =>
    `<span _tag="${name}" id="${id}" _attributes="{}">${inner}</span>`;

  it('splits only at the caret when the tag has tagged text inside it', () => {
    const html = tag(
      'seg',
      'dom_s',
      `ab${tag('name', 'dom_a', 'CD')}ef${tag('name', 'dom_b', 'GH')}ij`,
    );
    const { body, writer } = setup(html, 1);

    writer.tagger.splitTag();

    const segs = Array.from(body.querySelectorAll('[_tag="seg"]'));
    expect(segs.map((el) => el.textContent!.replace(/\uFEFF/g, ''))).toEqual(['a', 'bCDefGHij']);
    // The inner tags stay inside the tag, with the ids entities and panels know them by.
    expect(Array.from(segs[1]!.children).map((el) => el.id)).toEqual(['dom_a', 'dom_b']);
  });

  it('splits at the caret when the text is held in several adjacent text nodes', () => {
    const { body, writer } = setup(tag('seg', 'dom_s', 'abc'), 0);
    const seg = body.firstElementChild!;
    seg.append('defgh');
    const rng = writer.editor.selection.getRng();
    rng.setStart(seg.lastChild!, 2);
    rng.collapse(true);

    writer.tagger.splitTag();

    const segs = Array.from(body.querySelectorAll('[_tag="seg"]'));
    expect(segs.map((el) => el.textContent!.replace(/\uFEFF/g, ''))).toEqual(['abcde', 'fgh']);
    const [location, offset] = writer.editor.selection.setCursorLocation.mock.calls.at(-1);
    expect(location.textContent.slice(offset)).toBe('fgh');
    // Not offset 0: TinyMCE would move that caret into the first half.
    expect(offset).toBe(1);
  });

  it('puts the caret at the start of a second half that begins with a tag', () => {
    const { body, writer } = setup(tag('seg', 'dom_s', `ab${tag('name', 'dom_a', 'CD')}`), 2);

    writer.tagger.splitTag();

    const segs = Array.from(body.querySelectorAll('[_tag="seg"]'));
    expect(segs.map((el) => el.textContent!.replace(/\uFEFF/g, ''))).toEqual(['ab', 'CD']);
    const [location, offset] = writer.editor.selection.setCursorLocation.mock.calls.at(-1);
    expect(location.parentNode).toBe(segs[1]);
    expect(offset).toBe(1);
  });
});
