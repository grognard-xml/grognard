export interface VisibleSnippet {
  match: string;
  prefix: string;
  suffix: string;
}

export interface TextHit {
  matchIndex: number;
  start: number;
  end: number;
  line: number;
  column: number;
  snippet: VisibleSnippet;
  /** True when hit lies in a single raw XML text run (phase 2a replace). */
  replaceable?: boolean;
}

export interface FindFileResult {
  filePath: string;
  filename: string;
  matches: TextHit[];
  /** `contentSignature` of the text the matches were found in, so a jump can tell when the text
   * it lands in (the prepared tab, the live editor) differs and re-locate the hit. */
  searchedSignature?: string;
}

export type FindHighlightMode = 'active-only' | 'full' | 'scroll-only';

export interface PendingFindJump {
  contentForJump?: string;
  end: number;
  filePath: string;
  highlightMode?: FindHighlightMode;
  line: number;
  column: number;
  matchIndexInFile: number;
  query: string;
  /** See `FindFileResult.searchedSignature`. */
  searchedSignature?: string;
  start: number;
  ignoreCase: boolean;
  useRegex: boolean;
}
