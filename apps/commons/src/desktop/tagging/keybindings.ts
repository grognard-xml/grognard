export const DEFAULT_INSERT_TAG = 'p';
export const DEFAULT_LINE_BREAK_TAG = 'lb';

export const matchesTagPopupOpen = (event: KeyboardEvent): boolean =>
  (event.code === 'Enter' || event.code === 'NumpadEnter') && !event.shiftKey && !event.altKey;

export const matchesTagPopupPropagate = (event: KeyboardEvent): boolean =>
  (event.code === 'Enter' || event.code === 'NumpadEnter') && event.shiftKey;

export const matchesTagPopupQueueWalk = (event: KeyboardEvent): boolean =>
  (event.code === 'Enter' || event.code === 'NumpadEnter') && event.altKey;

export const matchesEditorAttribute = (event: KeyboardEvent): boolean =>
  (event.code === 'Enter' || event.code === 'NumpadEnter') && event.altKey && !event.shiftKey;

export const matchesEditorTagPopup = (event: KeyboardEvent): boolean =>
  (event.code === 'Enter' || event.code === 'NumpadEnter') && !event.shiftKey && !event.altKey;

export const matchesEditorLineBreak = (event: KeyboardEvent): boolean =>
  (event.code === 'Enter' || event.code === 'NumpadEnter') && event.shiftKey;

/** Cmd+/ (Ctrl+/). By character, not key position: many layouts need Shift for the slash. */
export const matchesEditorRepeatWrap = (event: KeyboardEvent): boolean =>
  event.key === '/' && (event.metaKey || event.ctrlKey) && !event.altKey;

export const matchesEditorRename = (event: KeyboardEvent): boolean => event.code === 'F2';

export const matchesWalkModeTag = (event: KeyboardEvent): boolean =>
  (event.code === 'Enter' || event.code === 'NumpadEnter') && !event.shiftKey && !event.altKey;

export const matchesWalkModeSkip = (event: KeyboardEvent): boolean =>
  event.code === 'Tab' && !event.shiftKey;
