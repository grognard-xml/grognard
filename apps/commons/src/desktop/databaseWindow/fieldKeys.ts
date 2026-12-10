import { isImeKeyboardEvent } from '../tagging/ime';

export type FieldKeyAction = 'save' | 'revert' | 'undo' | 'ignore';

/**
 * What a key should do to the field being edited.
 * A composing input method is ignored, so Enter and Escape never save or
 * revert a half-composed character.
 */
export function fieldKeyAction(event: {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  metaKey?: boolean;
  shiftKey?: boolean;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
}): FieldKeyAction {
  if (isImeKeyboardEvent(event)) return 'ignore';
  const modified = Boolean(event.metaKey || event.ctrlKey);
  if (modified && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'z') {
    return 'undo';
  }
  if (modified) return 'ignore';
  if (event.key === 'Escape') return 'revert';
  if (event.key === 'Enter') return 'save';
  return 'ignore';
}

/** Run the action. Returns false when the key was ignored, so nothing is written. */
export function runFieldKey(
  event: Parameters<typeof fieldKeyAction>[0],
  actions: { save?: () => void; revert?: () => void; undo?: () => void },
): boolean {
  const action = fieldKeyAction(event);
  if (action === 'ignore') return false;
  actions[action]?.();
  return true;
}
