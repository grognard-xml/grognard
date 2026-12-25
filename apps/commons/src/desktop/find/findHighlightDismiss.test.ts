import { keepingSelection, watchForFindDismiss } from './findHighlightDismiss';

const unwrap = (root: HTMLElement) => () => {
  root.querySelectorAll('span.lw-find-hit-active').forEach((span) => {
    span.replaceWith(...span.childNodes);
  });
  root.normalize();
};

const setup = (html: string) => {
  document.body.innerHTML = `<div id="body">${html}</div>`;
  return document.getElementById('body')!;
};

describe('keepingSelection', () => {
  test('keeps a caret inside and after a highlight', () => {
    const body = setup('<p>ab<span class="lw-find-hit-active">cd</span>ef</p>');
    const p = body.querySelector('p')!;
    const inside = p.querySelector('span')!.firstChild!;

    document.getSelection()!.setBaseAndExtent(inside, 1, p.lastChild!, 1);
    keepingSelection(document, unwrap(body));

    const selection = document.getSelection()!;
    expect(p.childNodes).toHaveLength(1);
    expect(selection.anchorNode).toBe(p.firstChild);
    expect(selection.anchorOffset).toBe(3);
    expect(selection.focusOffset).toBe(5);
  });

  test('stays on the far side of a tag', () => {
    const body = setup('<p>a<b>x</b>b<span class="lw-find-hit-active">cd</span></p>');
    const p = body.querySelector('p')!;
    const caret = p.querySelector('span')!.firstChild!;

    document.getSelection()!.setBaseAndExtent(caret, 2, caret, 2);
    keepingSelection(document, unwrap(body));

    expect(document.getSelection()!.anchorNode).toBe(p.lastChild);
    expect(document.getSelection()!.anchorOffset).toBe(3);
  });
});

describe('watchForFindDismiss', () => {
  test('Escape and edits clear the highlight only when there is one', () => {
    const body = setup('<p>ab<span class="lw-find-hit-active">cd</span></p>');
    const handlers: Record<string, (event?: unknown) => void> = {};
    const published: Record<string, () => void> = {};
    const editor = {
      getBody: () => body,
      on: (names: string, handler: (event?: unknown) => void) => {
        names.split(' ').forEach((name) => (handlers[name] = handler));
      },
    };
    (window as unknown as { writer: unknown }).writer = {
      editor,
      event: (name: string) => ({
        subscribe: (handler: () => void) => (published[name] = handler),
      }),
    };

    const clear = jest.fn(unwrap(body));
    watchForFindDismiss(clear);
    const preventDefault = jest.fn();

    handlers.keydown!({ key: 'a', preventDefault });
    expect(clear).not.toHaveBeenCalled();

    handlers.keydown!({ key: 'Escape', preventDefault });
    expect(clear).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);

    // Nothing left to clear: Escape is left to whatever else wants it.
    handlers.keydown!({ key: 'Escape', preventDefault });
    published.tagAdded!();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });
});
