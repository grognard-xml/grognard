import { fieldKeyAction, runFieldKey } from './fieldKeys';

describe('field keys', () => {
  it('does not save or revert while an input method is composing', () => {
    const save = jest.fn();
    const revert = jest.fn();
    const composing = { key: 'Enter', isComposing: true };
    expect(runFieldKey(composing, { save, revert })).toBe(false);
    expect(runFieldKey({ key: 'Escape', isComposing: true }, { save, revert })).toBe(false);
    expect(
      runFieldKey(
        { key: 'z', metaKey: true, isComposing: true },
        { save, revert, undo: jest.fn() },
      ),
    ).toBe(false);
    expect(save).not.toHaveBeenCalled();
    expect(revert).not.toHaveBeenCalled();
  });

  it('saves on Enter and reverts on Escape once composition has finished', () => {
    expect(fieldKeyAction({ key: 'Enter', isComposing: false })).toBe('save');
    expect(fieldKeyAction({ key: 'Escape', isComposing: false })).toBe('revert');
    expect(fieldKeyAction({ key: 'z', ctrlKey: true })).toBe('undo');
    expect(fieldKeyAction({ key: 'Tab' })).toBe('ignore');
  });
});
