import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import {
  findPunctuationBoundaryOffset,
  type BoundaryDirection,
} from '../../utilities/punctuationBoundaryNav';

/**
 * Option+←/→ (Mac) or Ctrl+←/→ (Windows/Linux) in Source mode: jump by punctuation and
 * whitespace, landing before the boundary — the same rule as the visual editor, for Chinese and
 * Japanese projects, where Monaco's own "word" jump is nearly useless (CJK punctuation is not a
 * word separator, so a whole run of clauses counts as one word). Shift extends the selection.
 *
 * The movement itself is `findPunctuationBoundaryOffset`, shared with the visual editor.
 */

/** Lines read on each side of the caret. Every line break is itself a boundary, so a window this
 * size always holds stops on both sides; it just keeps a key press from scanning a huge file. */
const WINDOW_LINES = 20;

const CONTEXT_KEY = 'grognardPunctuationBoundaryNav';

export interface LineSource {
  getLineCount(): number;
  getLineContent(lineNumber: number): string;
}

export interface SourcePosition {
  column: number;
  lineNumber: number;
}

/** Where the caret lands, or null when there is nowhere to go (start or end of the document). */
export const punctuationBoundaryTarget = (
  model: LineSource,
  position: SourcePosition,
  direction: BoundaryDirection,
): SourcePosition | null => {
  const first = Math.max(1, position.lineNumber - WINDOW_LINES);
  const last = Math.min(model.getLineCount(), position.lineNumber + WINDOW_LINES);
  const lines: string[] = [];
  for (let line = first; line <= last; line += 1) lines.push(model.getLineContent(line));

  let offset = 0;
  for (let line = first; line < position.lineNumber; line += 1) {
    offset += lines[line - first]!.length + 1;
  }
  offset += Math.min(position.column - 1, lines[position.lineNumber - first]!.length);

  const target = findPunctuationBoundaryOffset(lines.join('\n'), offset, direction);
  if (target === offset) return null;

  let remaining = target;
  for (let i = 0; i < lines.length; i += 1) {
    const length = lines[i]!.length;
    if (remaining <= length) return { lineNumber: first + i, column: remaining + 1 };
    remaining -= length + 1;
  }
  return null;
};

const isMacOS = () => typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent);

/**
 * Binds the keys on `editor`. They only act while enabled (a context key), so for other
 * languages Monaco's own word jump is left alone.
 */
export const registerPunctuationBoundaryNav = (editor: monaco.editor.IStandaloneCodeEditor) => {
  const enabled = editor.createContextKey<boolean>(CONTEXT_KEY, false);
  const modifier = isMacOS() ? monaco.KeyMod.Alt : monaco.KeyMod.CtrlCmd;

  const move = (direction: BoundaryDirection, extend: boolean) => {
    const model = editor.getModel();
    const selection = editor.getSelection();
    if (!model || !selection) return;
    const target = punctuationBoundaryTarget(model, selection.getPosition(), direction);
    if (!target) return;
    if (extend) {
      editor.setSelection(
        new monaco.Selection(
          selection.selectionStartLineNumber,
          selection.selectionStartColumn,
          target.lineNumber,
          target.column,
        ),
      );
    } else {
      editor.setPosition(target);
    }
    editor.revealPosition(target);
  };

  for (const extend of [false, true]) {
    const keys = modifier | (extend ? monaco.KeyMod.Shift : 0);
    editor.addCommand(keys | monaco.KeyCode.RightArrow, () => move('forward', extend), CONTEXT_KEY);
    editor.addCommand(keys | monaco.KeyCode.LeftArrow, () => move('backward', extend), CONTEXT_KEY);
  }

  return { setEnabled: (value: boolean) => enabled.set(value) };
};
