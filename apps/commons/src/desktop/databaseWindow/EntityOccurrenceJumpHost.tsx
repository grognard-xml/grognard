import { useAppState } from '@src/overmind';
import { useEffect, useRef, useState } from 'react';
import { useFindNavigation } from '../find/useFindNavigation';
import {
  OPEN_ENTITY_OCCURRENCE_EVENT,
  type OpenEntityOccurrenceDetail,
} from './entityOccurrenceJump';

/**
 * Stays mounted while the Database window is open and after it closes.
 * The jump waits until the editor is the visible window, because the database
 * window covers the editor until that switch.
 */
export const EntityOccurrenceJumpHost = () => {
  const { desktopWindowMode } = useAppState().ui;
  const { jumpToHit } = useFindNavigation();
  const pendingRef = useRef<OpenEntityOccurrenceDetail | null>(null);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<OpenEntityOccurrenceDetail>).detail;
      if (!detail?.filePath || !detail.query) return;
      pendingRef.current = detail;
      setRequest((current) => current + 1);
    };
    window.addEventListener(OPEN_ENTITY_OCCURRENCE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ENTITY_OCCURRENCE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (desktopWindowMode !== 'editor') return;
    const detail = pendingRef.current;
    if (!detail) return;
    pendingRef.current = null;
    jumpToHit({
      column: detail.column,
      contentForJump: detail.contentForJump,
      end: detail.end,
      filePath: detail.filePath,
      highlightMode: 'active-only',
      ignoreCase: false,
      line: detail.line,
      matchIndexInFile: detail.matchIndexInFile,
      query: detail.query,
      searchedSignature: detail.searchedSignature,
      start: detail.start,
      useRegex: false,
    });
  }, [desktopWindowMode, jumpToHit, request]);

  return null;
};
