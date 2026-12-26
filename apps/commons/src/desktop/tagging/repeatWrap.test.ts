import { repeatLastWrap, writeLastWrap } from './repeatWrap';
import { applyWrapTag } from './tagCommand';
import { fetchTagSuggestions, getEditorTagContext } from './tagSuggestions';

jest.mock('./tagCommand', () => ({ applyWrapTag: jest.fn() }));
jest.mock('./tagSuggestions', () => ({
  buildValidatorTarget: jest.fn(),
  fetchTagSuggestions: jest.fn(),
  getEditorTagContext: jest.fn(),
  withRespStmtOption: (tags: unknown) => tags,
}));
jest.mock('./taggerRuntime', () => ({ getBookmark: () => 'bookmark' }));

const context = (hasContentSelection: boolean) =>
  (getEditorTagContext as jest.Mock).mockReturnValue({ hasContentSelection });
const noPlugin = () => false;

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  window.writer = { editor: {} } as never;
  context(true);
  (fetchTagSuggestions as jest.Mock).mockResolvedValue([{ name: 'rs', invalid: false }]);
  (applyWrapTag as jest.Mock).mockReturnValue({ applied: true, tagName: 'rs' });
});

test('wraps the selection in the last tag, with the same type', async () => {
  writeLastWrap({ name: 'rs', attributeOverrides: { type: 'plant' } });

  await expect(repeatLastWrap(noPlugin)).resolves.toEqual({ applied: true, tagName: 'rs' });
  expect(applyWrapTag).toHaveBeenCalledWith('rs', 'bookmark', 'add', false, { type: 'plant' });
});

test.each([
  ['nothing is selected', false, 'rs', 'noSelection'],
  ['no tag has been used yet', true, null, 'noLastTag'],
  ['the schema does not allow the tag here', true, 'persName', 'invalid'],
])('does nothing when %s', async (_, selected, name, reason) => {
  context(selected);
  if (name) writeLastWrap({ name });

  await expect(repeatLastWrap(noPlugin)).resolves.toMatchObject({ applied: false, reason });
  expect(applyWrapTag).not.toHaveBeenCalled();
});
