jest.mock('monaco-editor/esm/vs/editor/editor.api', () => ({}), { virtual: true });

import { punctuationBoundaryTarget, type LineSource } from './punctuationBoundaryNav';

const doc = (...lines: string[]): LineSource => ({
  getLineCount: () => lines.length,
  getLineContent: (n) => lines[n - 1]!,
});

// 又南三百里，曰姑逢之山，無草木。 — columns are 1-based: 里 is 6, ， is 6th char (column 6).
const text = doc('又南三百里，曰姑逢之山，無草木。');

describe('punctuationBoundaryTarget', () => {
  it('goes forward to just before the next punctuation mark', () => {
    expect(punctuationBoundaryTarget(text, { lineNumber: 1, column: 1 }, 'forward')).toEqual({
      lineNumber: 1,
      column: 6,
    });
  });

  it('moves on to the one after when already before a mark', () => {
    expect(punctuationBoundaryTarget(text, { lineNumber: 1, column: 6 }, 'forward')).toEqual({
      lineNumber: 1,
      column: 12,
    });
  });

  it('goes back to just before the previous mark, not to the start of the clause', () => {
    expect(punctuationBoundaryTarget(text, { lineNumber: 1, column: 10 }, 'backward')).toEqual({
      lineNumber: 1,
      column: 6,
    });
  });

  it('crosses line breaks, which count as boundaries', () => {
    const two = doc('又南三百里', '曰姑逢之山');
    expect(punctuationBoundaryTarget(two, { lineNumber: 1, column: 1 }, 'forward')).toEqual({
      lineNumber: 1,
      column: 6,
    });
    expect(punctuationBoundaryTarget(two, { lineNumber: 1, column: 6 }, 'forward')).toEqual({
      lineNumber: 2,
      column: 6,
    });
    expect(punctuationBoundaryTarget(two, { lineNumber: 2, column: 3 }, 'backward')).toEqual({
      lineNumber: 1,
      column: 6,
    });
  });

  it('treats a run of marks as one stop', () => {
    const run = doc('山。」曰');
    expect(punctuationBoundaryTarget(run, { lineNumber: 1, column: 1 }, 'forward')).toEqual({
      lineNumber: 1,
      column: 2,
    });
    expect(punctuationBoundaryTarget(run, { lineNumber: 1, column: 2 }, 'forward')).toEqual({
      lineNumber: 1,
      column: 5,
    });
  });

  it('has nowhere to go at the ends of the document', () => {
    expect(punctuationBoundaryTarget(text, { lineNumber: 1, column: 1 }, 'backward')).toBeNull();
    expect(punctuationBoundaryTarget(text, { lineNumber: 1, column: 17 }, 'forward')).toBeNull();
  });

  it('only reads a window around the caret in a long document', () => {
    const lines = Array.from({ length: 5000 }, () => '山水');
    const reads = jest.fn((n: number) => lines[n - 1]!);
    const long: LineSource = { getLineCount: () => lines.length, getLineContent: reads };
    punctuationBoundaryTarget(long, { lineNumber: 2500, column: 1 }, 'forward');
    expect(reads.mock.calls.length).toBeLessThanOrEqual(41);
  });
});
