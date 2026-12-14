import { fireEvent, render, screen } from '@testing-library/react';
import { CurationPreviewDialog } from './CurationPreviewDialog';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('react-window', () => ({ List: () => null }));

const lines = [
  { id: 'a', text: 'one', lang: null, group: 'Role links' },
  { id: 'b', text: 'two', lang: null, group: 'Duplicate names' },
  { id: 'c', text: 'three', lang: null, group: 'Duplicate names' },
];

it('ticks and unticks every line of one kind', () => {
  const onSetLines = jest.fn();
  render(
    <CurationPreviewDialog
      open
      title="Auto-clean"
      lines={lines}
      excluded={new Set(['c'])}
      busy={false}
      onToggle={jest.fn()}
      onToggleAll={jest.fn()}
      onSetLines={onSetLines}
      onApply={jest.fn()}
      onClose={jest.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: /Role links/ }));
  expect(onSetLines).toHaveBeenLastCalledWith(['a'], false);
  // Partly ticked: the first click ticks the rest.
  fireEvent.click(screen.getByRole('checkbox', { name: /Duplicate names/ }));
  expect(onSetLines).toHaveBeenLastCalledWith(['b', 'c'], true);
});
