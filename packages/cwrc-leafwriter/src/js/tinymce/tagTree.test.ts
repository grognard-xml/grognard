import { enclosingTag, firstChildTag, selectedTag, tagTreeStep } from './tagTree';

const isTag = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE && (node as Element).hasAttribute('_tag');

const setup = () => {
  document.body.innerHTML =
    '<div _tag="p" id="p">甲<span class="wrap"><span _tag="seg" id="seg">乙<span _tag="term" id="term">丙</span></span></span>丁</div>';
  const byId = (id: string) => document.getElementById(id)!;
  return { p: byId('p'), seg: byId('seg'), term: byId('term') };
};

describe('tag tree', () => {
  it('walks out past wrappers and back in', () => {
    const { p, seg, term } = setup();

    expect(enclosingTag(term.parentNode, document.body, isTag)).toBe(seg);
    expect(enclosingTag(seg.parentNode, document.body, isTag)).toBe(p);
    expect(enclosingTag(p.parentNode, document.body, isTag)).toBeNull();
    expect(firstChildTag(p, isTag)).toBe(seg);
    expect(firstChildTag(term, isTag)).toBeNull();
  });

  it('reads a node selected from outside as that tag', () => {
    const { seg } = setup();
    const range = document.createRange();
    range.selectNode(seg);

    expect(selectedTag(range, document.body, isTag)).toBe(seg);
  });

  it('reads a tag whose whole text is selected, but not part of it or a caret', () => {
    const { seg } = setup();
    const range = document.createRange();
    range.selectNodeContents(seg);
    expect(selectedTag(range, document.body, isTag)).toBe(seg);

    range.setStart(seg.firstChild!, 1);
    expect(selectedTag(range, document.body, isTag)).toBeNull();

    range.collapse(true);
    expect(selectedTag(range, document.body, isTag)).toBeNull();
  });

  it('maps Ctrl+Option+down to out and up to in on a Mac', () => {
    const press = (code: string) =>
      new KeyboardEvent('keydown', { code, ctrlKey: true, altKey: true });

    expect(tagTreeStep(press('ArrowDown'), true)).toBe('out');
    expect(tagTreeStep(press('ArrowUp'), true)).toBe('in');
    expect(tagTreeStep(press('ArrowDown'), false)).toBeNull();
  });
});
