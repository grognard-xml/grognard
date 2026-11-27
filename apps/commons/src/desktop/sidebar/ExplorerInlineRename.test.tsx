import { act, fireEvent, render, screen } from '@testing-library/react';
import { ExplorerInlineRename } from './ExplorerInlineRename';

const setup = (over: Partial<React.ComponentProps<typeof ExplorerInlineRename>> = {}) => {
  const onCommit = jest.fn(async () => true);
  const onCancel = jest.fn();
  render(
    <ExplorerInlineRename
      isDirectory={false}
      name="NanYi_clean.xml"
      onCancel={onCancel}
      onCommit={onCommit}
      {...over}
    />,
  );
  const input = screen.getByLabelText('Rename') as HTMLInputElement;
  return { input, onCancel, onCommit };
};

describe('ExplorerInlineRename', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('takes focus and selects the file name but not its extension', () => {
    const { input } = setup();
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('NanYi_clean'.length);
  });

  it('selects the whole name of a folder, even one with a dot', () => {
    const { input } = setup({ isDirectory: true, name: 'v1.2' });
    expect(input.selectionEnd).toBe('v1.2'.length);
  });

  it('commits the typed name on Enter', () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: 'Renamed.xml' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith('Renamed.xml');
  });

  it('cancels on Escape without committing, even though focus is then lost', () => {
    const { input, onCancel, onCommit } = setup();
    act(() => {
      jest.advanceTimersByTime(200);
    });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('commits when focus leaves, but ignores the blur while the field is still settling', () => {
    const { input, onCommit } = setup();
    fireEvent.blur(input); // the closing context menu taking focus back
    expect(onCommit).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(200);
    });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('keeps its own key presses away from the tree shortcuts', () => {
    const outer = jest.fn();
    render(
      <div onKeyDown={outer}>
        <ExplorerInlineRename
          isDirectory={false}
          name="a.xml"
          onCancel={jest.fn()}
          onCommit={jest.fn(async () => true)}
        />
      </div>,
    );
    const input = screen.getByLabelText('Rename');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Delete' });
    expect(outer).not.toHaveBeenCalled();
  });

  it('stays open and focused when the rename fails, and can be tried again', async () => {
    const onCommit = jest.fn(async () => false);
    const { input } = setup({ onCommit });
    fireEvent.keyDown(input, { key: 'Enter' });
    await act(async () => {});
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledTimes(2);
  });
});
