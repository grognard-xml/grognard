import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AttributesPanel } from './AttributesPanel';
import { commitAttributeDraft } from './attributeDraft';

/** How typing in the Attributes panel reaches the document. */

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

jest.mock('@src/overmind', () => {
  const state = { project: { activeTabPath: '/doc.xml' }, editor: { readonly: false } };
  const actions = { ui: { notifyViaSnackbar: jest.fn() } };
  return { useAppState: () => state, useActions: () => actions, __actions: actions };
});

jest.mock('jotai', () => ({ ...jest.requireActual('jotai'), useAtomValue: () => ({}) }));

jest.mock('./tagSuggestions', () => ({
  getEditorTagContext: () => ({ tagElement: document.getElementById('dom_1') }),
}));

jest.mock('./attributeSuggestions', () => ({
  fetchSchemaAttributes: async () => [
    { name: 'xml:id' },
    { name: 'corresp' },
    { name: 'cert', choices: ['high', 'low'] },
    { name: 'type' },
  ],
  schemaAttributeContextKey: (tag: string) => tag,
}));

const notify = jest.requireMock('@src/overmind').__actions.ui.notifyViaSnackbar as jest.Mock;
const editStructureTag = jest.fn();

const element = () => document.getElementById('dom_1')!;
const attributes = () => JSON.parse(element().getAttribute('_attributes')!);

const setup = async (initial: Record<string, string> = { 'xml:id': 'seg1' }) => {
  const doc = document.createElement('div');
  doc.innerHTML = `<span id="dom_1" _tag="seg">a</span><span id="dom_2" _tag="seg">b</span>`;
  document.body.appendChild(doc);
  element().setAttribute('_attributes', JSON.stringify(initial));
  document
    .getElementById('dom_2')!
    .setAttribute('_attributes', JSON.stringify({ 'xml:id': 'taken' }));

  editStructureTag.mockImplementation((_tag: unknown, next: Record<string, string>) =>
    element().setAttribute('_attributes', JSON.stringify(next)),
  );
  (window as unknown as { writer: unknown }).writer = {
    schemaManager: { getIdName: () => 'xml:id' },
    editor: { undoManager: { transact: (fn: () => void) => fn() }, getBody: () => doc },
    overmindState: { ui: { editorViewMode: 'visual' } },
    utilities: { getElementXPath: () => '/seg' },
    tagger: {
      getAttributesForTag: (el: Element) => JSON.parse(el.getAttribute('_attributes') ?? '{}'),
      getCurrentTag: () => [element()],
      editStructureTag,
    },
    event: () => ({ publish: jest.fn(), subscribe: jest.fn(), unsubscribe: jest.fn() }),
  };

  const user = userEvent.setup();
  render(<AttributesPanel />);
  await screen.findByRole('combobox', { name: 'Select' });
  return user;
};

afterEach(() => {
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

describe('AttributesPanel editing', () => {
  it('writes nothing while typing, so a value may pass through a taken ID', async () => {
    const user = await setup();
    const field = screen.getByRole('textbox', { name: 'xml:id' });

    await user.clear(field);
    await user.type(field, 'taken');
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(editStructureTag).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();

    await user.type(field, '2{Enter}');
    expect(attributes()['xml:id']).toBe('taken2');
    expect(editStructureTag).toHaveBeenCalledTimes(1);
  });

  it('keeps a refused value after Enter, and drops it on leaving the field', async () => {
    const user = await setup();
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'xml:id' });

    await user.clear(field);
    await user.type(field, 'taken{Enter}');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(field.value).toBe('taken');
    expect(attributes()['xml:id']).toBe('seg1');

    await user.tab();
    expect(field.value).toBe('seg1');
    expect(attributes()['xml:id']).toBe('seg1');
  });

  it('writes the value on leaving the field', async () => {
    const user = await setup();
    const field = screen.getByRole('textbox', { name: 'xml:id' });

    await user.type(field, 'b');
    await user.tab();
    expect(attributes()['xml:id']).toBe('seg1b');
  });

  it('wraps long values without letting a line break into them', async () => {
    const user = await setup();
    const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'xml:id' });
    expect(field.tagName).toBe('TEXTAREA');

    await user.clear(field);
    await user.click(field);
    await user.paste('a\nb');
    expect(field.value).toBe('a b');

    await user.type(field, '{Shift>}{Enter}{/Shift}');
    expect(field.value).toBe('a b');
  });

  it('writes a pending value when asked before a save', async () => {
    const user = await setup();

    await user.type(screen.getByRole('textbox', { name: 'xml:id' }), 'b');
    act(() => {
      commitAttributeDraft();
    });
    expect(attributes()['xml:id']).toBe('seg1b');
  });

  it('adds an attribute by tabbing in and typing, without opening the list first', async () => {
    const user = await setup();

    screen.getByRole('button', { name: 'Remove xml:id' }).focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Select' }));

    await user.keyboard('corr');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Value' }));

    await user.keyboard('#lem1{Enter}');
    expect(attributes()).toEqual({ 'xml:id': 'seg1', corresp: '#lem1' });
  });

  it('takes a value from a fixed list by typing', async () => {
    const user = await setup();

    await user.click(screen.getByRole('combobox', { name: 'Select' }));
    await user.keyboard('cert{Enter}');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Value' }));

    await user.keyboard('lo{Enter}');
    expect(editStructureTag).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(attributes().cert).toBe('low');
  });
});
