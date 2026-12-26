import type { NodeDetail } from '@cwrc/leafwriter-validator';
import { applyWrapTag, type ApplyTagResult } from './tagCommand';
import {
  buildValidatorTarget,
  fetchTagSuggestions,
  getEditorTagContext,
  withRespStmtOption,
} from './tagSuggestions';
import { getBookmark } from './taggerRuntime';

/** The tag last wrapped around a selection, for Cmd+/. */
const LAST_WRAP_KEY = 'grognard:lastWrapTag';

export type LastWrap = Pick<NodeDetail, 'name' | 'attributeOverrides'>;

export const readLastWrap = (): LastWrap | null => {
  try {
    return JSON.parse(sessionStorage.getItem(LAST_WRAP_KEY) ?? 'null');
  } catch {
    return null;
  }
};

export const writeLastWrap = ({ name, attributeOverrides }: LastWrap) => {
  try {
    sessionStorage.setItem(LAST_WRAP_KEY, JSON.stringify({ name, attributeOverrides }));
  } catch {
    // ignore
  }
};

export type RepeatWrapResult =
  | ApplyTagResult
  | { applied: false; reason: 'noSelection' | 'noLastTag' }
  | { applied: false; reason: 'invalid'; tagName: string };

/** Wrap the selection in the last wrap tag, if the schema allows it here. */
export const repeatLastWrap = async (
  /** Lets a plugin that owns a tag handle it, as it does from the tag popup. */
  runPluginCommand: (tagName: string) => boolean,
): Promise<RepeatWrapResult> => {
  const context = getEditorTagContext();
  if (!context?.hasContentSelection) return { applied: false, reason: 'noSelection' };
  const last = readLastWrap();
  if (!last) return { applied: false, reason: 'noLastTag' };

  if (runPluginCommand(last.name)) return { applied: false };

  // Taken before the schema lookup, in case the selection moves while we wait.
  const bookmark = getBookmark(window.writer!.editor!);
  const tags = withRespStmtOption(await fetchTagSuggestions(buildValidatorTarget('wrap', context)));
  if (!tags.some((tag) => tag.name === last.name && !tag.invalid)) {
    return { applied: false, reason: 'invalid', tagName: last.name };
  }
  return applyWrapTag(last.name, bookmark, 'add', false, last.attributeOverrides);
};
