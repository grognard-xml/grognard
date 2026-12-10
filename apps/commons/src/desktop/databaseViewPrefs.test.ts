import {
  DEFAULT_LIST_COLUMNS,
  DEFAULT_LEFT_PANE_WIDTH,
  LIST_COLUMNS_STORAGE_KEY,
  MIN_LEFT_PANE_WIDTH,
  MIN_CENTER_PANE_WIDTH,
  MIN_RIGHT_PANE_WIDTH,
  NOTES_RAIL_WIDTH,
  PANE_DIVIDER_WIDTH,
  PANE_LAYOUT_STORAGE_KEY,
  fitPaneLayout,
  normalizeListColumns,
  readStoredListColumns,
  readStoredPaneLayout,
  toggleListColumn,
  writeStoredListColumns,
  writeStoredPaneLayout,
  LIST_COLUMN_WIDTHS_STORAGE_KEY,
  MAX_LIST_COLUMN_WIDTH,
  MIN_LIST_COLUMN_WIDTH,
  normalizeListColumnWidths,
  readStoredListColumnWidths,
  writeStoredListColumnWidths,
} from './databaseViewPrefs';
import { listGridTemplate } from './databaseWindow/databaseListColumns';

describe('database list column prefs', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uses the person default, including a separate dates column', () => {
    expect(readStoredListColumns('person')).toEqual(['name', 'romanized', 'dates', 'authority']);
  });

  it('drops unknown ids, keeps name, and restores canonical order', () => {
    localStorage.setItem(
      LIST_COLUMNS_STORAGE_KEY,
      JSON.stringify({ person: ['authority', 'nope', 'dates'] }),
    );
    expect(readStoredListColumns('person')).toEqual(['name', 'dates', 'authority']);
  });

  it('falls back to the kind default when the stored value is not a list', () => {
    expect(normalizeListColumns('place', 'adminLevel')).toEqual(DEFAULT_LIST_COLUMNS.place);
    localStorage.setItem(LIST_COLUMNS_STORAGE_KEY, JSON.stringify({ work: 'title' }));
    expect(readStoredListColumns('work')).toEqual(DEFAULT_LIST_COLUMNS.work);
  });

  it('round-trips a toggle without turning the name column off', () => {
    const hidden = toggleListColumn('person', DEFAULT_LIST_COLUMNS.person, 'romanized');
    expect(hidden).toEqual(['name', 'dates', 'authority']);
    writeStoredListColumns('person', hidden);
    expect(readStoredListColumns('person')).toEqual(hidden);
    expect(toggleListColumn('person', hidden, 'name')).toEqual(hidden);
  });

  it("never falls back to another kind's defaults", () => {
    expect(toggleListColumn('place', [], 'subtype')).toEqual(['name', 'subtype']);
    expect(toggleListColumn('place', ['name'], 'name')).toEqual(['name']);
  });

  it('falls back when storage throws', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readStoredListColumns('person')).toEqual(DEFAULT_LIST_COLUMNS.person);
    jest.restoreAllMocks();
  });
});

describe('database window pane prefs', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to a wide list and an open notes column', () => {
    expect(readStoredPaneLayout()).toEqual({
      leftWidth: DEFAULT_LEFT_PANE_WIDTH,
      rightWidth: 300,
      notesCollapsed: false,
    });
  });

  it('raises a too-small width to the minimum and ignores a bad collapse flag', () => {
    localStorage.setItem(
      PANE_LAYOUT_STORAGE_KEY,
      JSON.stringify({ leftWidth: 10, rightWidth: 'wide', notesCollapsed: 'yes' }),
    );
    expect(readStoredPaneLayout()).toEqual({
      leftWidth: MIN_LEFT_PANE_WIDTH,
      rightWidth: 300,
      notesCollapsed: false,
    });
  });

  it('round-trips a collapsed notes column', () => {
    writeStoredPaneLayout({ leftWidth: 480.4, rightWidth: 260, notesCollapsed: true });
    expect(readStoredPaneLayout()).toEqual({
      leftWidth: 480,
      rightWidth: 260,
      notesCollapsed: true,
    });
  });
});

describe('fitPaneLayout', () => {
  const saved = { leftWidth: 440, rightWidth: 300, notesCollapsed: false };
  const roomFor = (left: number, right: number, dividers = 2) =>
    left + right + MIN_CENTER_PANE_WIDTH + PANE_DIVIDER_WIDTH * dividers;

  it('keeps the saved widths when they fit, or before the window is measured', () => {
    expect(fitPaneLayout(saved, 1600)).toEqual({ leftWidth: 440, rightWidth: 300 });
    expect(fitPaneLayout(saved, 0)).toEqual({ leftWidth: 440, rightWidth: 300 });
  });

  it('shrinks the notes column first, then the list', () => {
    expect(fitPaneLayout(saved, roomFor(440, 250))).toEqual({ leftWidth: 440, rightWidth: 250 });
    expect(fitPaneLayout(saved, roomFor(300, MIN_RIGHT_PANE_WIDTH))).toEqual({
      leftWidth: 300,
      rightWidth: MIN_RIGHT_PANE_WIDTH,
    });
  });

  it('stops at the minimums in a very narrow window', () => {
    expect(fitPaneLayout(saved, 400)).toEqual({
      leftWidth: MIN_LEFT_PANE_WIDTH,
      rightWidth: MIN_RIGHT_PANE_WIDTH,
    });
  });

  it('uses the rail width and one divider when notes are collapsed', () => {
    const collapsed = { ...saved, notesCollapsed: true };
    expect(fitPaneLayout(collapsed, 1600)).toEqual({
      leftWidth: 440,
      rightWidth: NOTES_RAIL_WIDTH,
    });
    expect(fitPaneLayout(collapsed, roomFor(400, NOTES_RAIL_WIDTH, 1))).toEqual({
      leftWidth: 400,
      rightWidth: NOTES_RAIL_WIDTH,
    });
  });
});

describe('list column widths', () => {
  it('keeps known columns, clamps widths, and drops anything else', () => {
    expect(
      normalizeListColumnWidths({
        name: 20,
        dates: 140.6,
        bogus: 100,
        romanized: 'wide',
        authority: 5000,
      }),
    ).toEqual({ name: MIN_LIST_COLUMN_WIDTH, dates: 141, authority: MAX_LIST_COLUMN_WIDTH });
    expect(normalizeListColumnWidths(null)).toEqual({});
    expect(normalizeListColumnWidths([120])).toEqual({});
  });

  it('round-trips through storage', () => {
    writeStoredListColumnWidths({ name: 180, dates: 90 });
    expect(readStoredListColumnWidths()).toEqual({ name: 180, dates: 90 });
    localStorage.setItem(LIST_COLUMN_WIDTHS_STORAGE_KEY, '{not json');
    expect(readStoredListColumnWidths()).toEqual({});
  });

  it('gives a resized column its width and leaves the others flexible', () => {
    expect(listGridTemplate(['name', 'dates'], { dates: 90 })).toBe('minmax(72px, 1.6fr) 90px');
    expect(listGridTemplate(['name', 'dates'])).toBe('minmax(72px, 1.6fr) minmax(48px, 1fr)');
  });
});
