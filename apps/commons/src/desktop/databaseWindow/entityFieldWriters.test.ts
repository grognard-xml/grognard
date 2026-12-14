import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import {
  FieldInputError,
  applyFieldUndo,
  parseYearInput,
  workDatesFromEntity,
  writeWorkDates,
  type WorkDateDraft,
  editNameRows,
  editNameTypes,
  fieldUndo,
  personDatesFromEntity,
  writePersonDates,
  writeTypedName,
  repeatableRows,
  writeRepeatableRow,
  type EntityFieldStore,
  type RepeatableRow,
} from './entityFieldWriters';

const entity = (overrides: Partial<EntitySummary>): EntitySummary =>
  ({
    id: 'person-51',
    kind: 'person',
    names: ['郭璞'],
    nameEntries: [{ text: '郭璞', lang: 'zh', type: 'primary' }],
    romanized: null,
    description: null,
    subtype: null,
    authorities: [],
    familyName: null,
    givenName: null,
    startYear: null,
    endYear: null,
    workDate: null,
    workType: null,
    nationalities: [],
    placesOfOrigin: [],
    authors: [],
    nobleTitles: [],
    roles: [],
    origins: [],
    rejectedCount: 0,
    rejectedAssertions: [],
    rejectedConcordances: [],
    assertions: [],
    ...overrides,
  }) as EntitySummary;

describe('editNameRows', () => {
  it('lists only the names there are, grouped by type, several of one type included', () => {
    const rows = editNameRows(
      entity({
        nameEntries: [
          { text: '郭璞', lang: 'zh', type: 'primary' },
          { text: '景純', lang: 'zh', type: 'art' },
          { text: '景纯', lang: 'zh', type: 'courtesy' },
          { text: '景純', lang: 'zh', type: 'courtesy' },
        ],
      }),
    );
    expect(rows.map((row) => [row.type, row.text])).toEqual([
      ['courtesy', '景纯'],
      ['courtesy', '景純'],
      ['art', '景純'],
    ]);
  });

  it('does not offer a courtesy name on a place', () => {
    expect(editNameRows(entity({ kind: 'place' }))).toEqual([]);
    expect(editNameTypes('place')).toEqual(['translation', 'variant', 'unclassified']);
  });
});

describe('writeTypedName', () => {
  const store = () =>
    ({
      sqliteRenameNameByText: jest.fn().mockResolvedValue(true),
      sqliteAddName: jest.fn().mockResolvedValue({}),
      sqliteRemoveTypedName: jest.fn().mockResolvedValue(true),
      sqliteUpdateNames: jest.fn().mockResolvedValue(1),
    }) as unknown as EntityFieldStore & {
      sqliteRenameNameByText: jest.Mock;
      sqliteAddName: jest.Mock;
      sqliteRemoveTypedName: jest.Mock;
    };

  it('renames a courtesy name in place', async () => {
    const fake = store();
    const wrote = await writeTypedName(
      fake,
      'person-51',
      { type: 'courtesy', text: '景纯', lang: 'zh' },
      { type: 'courtesy', text: '景純', lang: 'zh' },
    );
    expect(wrote).toBe(true);
    expect(fake.sqliteRenameNameByText).toHaveBeenCalledWith({
      entityId: 'person-51',
      fromText: '景純',
      toText: '景纯',
      nameType: 'courtesy',
    });
    expect(fake.sqliteAddName).not.toHaveBeenCalled();
    expect(fake.sqliteRemoveTypedName).not.toHaveBeenCalled();
  });

  it('changes the type of one row only', async () => {
    const fake = store();
    await writeTypedName(
      fake,
      'person-51',
      { type: 'art', text: '景純', lang: 'zh' },
      { type: 'courtesy', text: '景純', lang: 'zh' },
    );
    expect(
      (fake as unknown as { sqliteUpdateNames: jest.Mock }).sqliteUpdateNames,
    ).toHaveBeenCalledWith({
      entityId: 'person-51',
      text: '景純',
      nameType: 'art',
      fromNameType: 'courtesy',
    });
    expect(fake.sqliteAddName).not.toHaveBeenCalled();
    expect(fake.sqliteRemoveTypedName).not.toHaveBeenCalled();
  });

  it('does not write when the text is unchanged', async () => {
    const fake = store();
    const wrote = await writeTypedName(
      fake,
      'person-51',
      { type: 'courtesy', text: '景純', lang: null },
      { type: 'courtesy', text: '景純', lang: null },
    );
    expect(wrote).toBe(false);
    expect(fake.sqliteRenameNameByText).not.toHaveBeenCalled();
  });
});

describe('person dates', () => {
  it('reads floruit from the work-date row', () => {
    expect(
      personDatesFromEntity({
        startYear: 276,
        endYear: 324,
        workDate: { startYear: 276, endYear: 324, startPrecision: 'fl.', endPrecision: null },
        assertions: [],
      }),
    ).toMatchObject({ birthYear: '276', birthPrecision: 'fl.', deathYear: '324' });
  });

  it('writes floruit by clearing birth and death', async () => {
    const setDate = jest.fn().mockResolvedValue(undefined);
    const setWork = jest.fn().mockResolvedValue(undefined);
    const fake = {
      sqliteSetUserDate: setDate,
      sqliteSetUserWorkDate: setWork,
    } as unknown as EntityFieldStore;
    const previous = {
      birthYear: '276',
      birthBce: false,
      birthPrecision: 'b.',
      deathYear: '324',
      deathBce: false,
      deathPrecision: 'd.',
    };
    const next = { ...previous, birthPrecision: 'fl.' };
    expect(await writePersonDates(fake, 'person-51', next, previous)).toBe(true);
    expect(setDate).toHaveBeenCalledWith({
      entityId: 'person-51',
      part: 'birth',
      year: null,
      precision: null,
    });
    expect(setWork).toHaveBeenCalledWith({
      entityId: 'person-51',
      startYear: 276,
      endYear: 324,
      startPrecision: 'fl.',
      endPrecision: null,
    });
  });
});

describe('applyFieldUndo', () => {
  it('writes the previous value, then the edited value on the next press', async () => {
    const calls: string[] = [];
    const slot = fieldUndo(
      'person-51',
      async () => {
        calls.push('previous');
      },
      async () => {
        calls.push('current');
      },
    );
    const once = await applyFieldUndo(slot);
    const twice = await applyFieldUndo(once);
    expect(calls).toEqual(['previous', 'current']);
    expect(twice.undone).toBe(false);
  });
});

describe('year input', () => {
  it('reads plain, full-width, and marked years', () => {
    expect(parseYearInput('276', false)).toBe(276);
    expect(parseYearInput('２７６', false)).toBe(276);
    expect(parseYearInput(' 276年 ', false)).toBe(276);
    expect(parseYearInput('前221', false)).toBe(-221);
    expect(parseYearInput('公元前221年', false)).toBe(-221);
    expect(parseYearInput('221 BCE', false)).toBe(-221);
    expect(parseYearInput('－221', false)).toBe(-221);
    expect(parseYearInput('221', true)).toBe(-221);
    expect(parseYearInput('', true)).toBeNull();
  });

  it('refuses anything else instead of clearing the date', () => {
    expect(() => parseYearInput('約276', false)).toThrow(FieldInputError);
    expect(() => parseYearInput('276?', false)).toThrow(FieldInputError);
  });

  it('writes nothing when a year cannot be read', async () => {
    const setDate = jest.fn().mockResolvedValue(undefined);
    const fake = {
      sqliteSetUserDate: setDate,
      sqliteSetUserWorkDate: jest.fn(),
    } as unknown as EntityFieldStore;
    const previous = personDatesFromEntity(entity({ startYear: 276, endYear: 324 }));
    await expect(
      writePersonDates(fake, 'person-51', { ...previous, deathYear: 'x324' }, previous),
    ).rejects.toThrow(FieldInputError);
    expect(setDate).not.toHaveBeenCalled();
  });
});

describe('BCE dates', () => {
  it('keeps a BCE floruit BCE when another part of the dates changes', async () => {
    const setWork = jest.fn().mockResolvedValue(undefined);
    const fake = {
      sqliteSetUserDate: jest.fn().mockResolvedValue(undefined),
      sqliteSetUserWorkDate: setWork,
    } as unknown as EntityFieldStore;
    const previous = personDatesFromEntity({
      startYear: -350,
      endYear: -300,
      workDate: { startYear: -350, endYear: -300, startPrecision: 'fl.', endPrecision: null },
      assertions: [],
    });
    expect(previous).toMatchObject({ birthYear: '350', birthBce: true, deathBce: true });
    await writePersonDates(fake, 'person-51', { ...previous, deathYear: '290' }, previous);
    expect(setWork).toHaveBeenCalledWith(
      expect.objectContaining({ startYear: -350, endYear: -290, startPrecision: 'fl.' }),
    );
  });

  it('keeps a BCE work date BCE', async () => {
    const setWork = jest.fn().mockResolvedValue(undefined);
    const fake = { sqliteSetUserWorkDate: setWork } as unknown as EntityFieldStore;
    const previous: WorkDateDraft = workDatesFromEntity({
      startYear: -500,
      endYear: -479,
      workDate: { startYear: -500, endYear: -479, startPrecision: null, endPrecision: null },
    });
    expect(previous).toMatchObject({ startYear: '500', startBce: true, endBce: true });
    await writeWorkDates(fake, 'work-1', { ...previous, startPrecision: 'ca.' }, previous);
    expect(setWork).toHaveBeenCalledWith(
      expect.objectContaining({ startYear: -500, endYear: -479, startPrecision: 'ca.' }),
    );
  });
});

describe('typed names', () => {
  it('removes only the cleared row type, and asks for a translation language', async () => {
    const remove = jest.fn().mockResolvedValue(true);
    const fake = { sqliteRemoveTypedName: remove } as unknown as EntityFieldStore;
    await writeTypedName(
      fake,
      'person-51',
      { type: 'dharma', text: '', lang: null },
      { type: 'dharma', text: '玄奘', lang: null },
    );
    expect(remove).toHaveBeenCalledWith({
      entityId: 'person-51',
      text: '玄奘',
      nameType: 'dharma',
    });
    await expect(
      writeTypedName(
        fake,
        'person-51',
        { type: 'translation', text: 'Guo Pu', lang: '' },
        { type: 'translation', text: '', lang: '' },
      ),
    ).rejects.toThrow(FieldInputError);
  });
});

const assertion = (
  element: string,
  value: string,
  key: string,
  status: 'active' | 'rejected' = 'active',
) => ({
  key,
  element,
  value,
  status,
  origin: 'authority' as const,
  source: 'cbdb',
  ref: null,
});

describe('repeatable rows', () => {
  it('lists active offices and one blank row', () => {
    const rows = repeatableRows(
      entity({
        assertions: [
          assertion('affiliation', '尚書令', 'person_offices:1'),
          assertion('affiliation', '侍中', 'person_offices:2', 'rejected'),
          assertion('nationality', '晉', 'person_nationalities:3'),
        ],
      }),
      'office',
    );
    expect(rows).toEqual([
      { key: 'person_offices:1', keys: ['person_offices:1'], text: '尚書令' },
      { key: null, keys: [], text: '' },
    ]);
  });

  const store = () =>
    ({
      sqliteAddPersonLabel: jest
        .fn()
        .mockResolvedValue({ status: 'added', key: 'person_offices:9' }),
      sqliteRenamePersonLabel: jest.fn().mockResolvedValue('renamed'),
      sqliteRemoveAssertion: jest.fn().mockResolvedValue(true),
      sqliteRestoreAssertion: jest.fn().mockResolvedValue(false),
    }) as unknown as EntityFieldStore & {
      sqliteAddPersonLabel: jest.Mock;
      sqliteRenamePersonLabel: jest.Mock;
      sqliteRemoveAssertion: jest.Mock;
      sqliteRestoreAssertion: jest.Mock;
    };

  it('renames an office in place', async () => {
    const fake = store();
    expect(
      await writeRepeatableRow(
        fake,
        'person-51',
        'office',
        { key: 'person_offices:1', keys: ['person_offices:1'], text: '中書令' },
        { key: 'person_offices:1', keys: ['person_offices:1'], text: '尚書令' },
      ),
    ).toBe(true);
    expect(fake.sqliteRenamePersonLabel).toHaveBeenCalledWith({
      entityId: 'person-51',
      key: 'person_offices:1',
      text: '中書令',
    });
    expect(fake.sqliteAddPersonLabel).not.toHaveBeenCalled();
  });

  it('adds a row and records its key for undo', async () => {
    const fake = store();
    const next: RepeatableRow = { key: null, keys: [], text: '尚書' };
    expect(
      await writeRepeatableRow(fake, 'person-51', 'office', next, {
        key: null,
        keys: [],
        text: '',
      }),
    ).toBe(true);
    expect(fake.sqliteAddPersonLabel).toHaveBeenCalledWith({
      entityId: 'person-51',
      kind: 'office',
      text: '尚書',
    });
    expect(next.key).toBe('person_offices:9');
  });

  it('reports a value already in the list instead of dropping it', async () => {
    const fake = store();
    fake.sqliteAddPersonLabel.mockResolvedValue({ status: 'duplicate' });
    await expect(
      writeRepeatableRow(
        fake,
        'person-51',
        'dynasty',
        { key: null, keys: [], text: '晉' },
        { key: null, keys: [], text: '' },
      ),
    ).rejects.toThrow(FieldInputError);
    fake.sqliteRenamePersonLabel.mockResolvedValue('duplicate');
    await expect(
      writeRepeatableRow(
        fake,
        'person-51',
        'dynasty',
        { key: 'person_nationalities:1', keys: ['person_nationalities:1'], text: '晉' },
        { key: 'person_nationalities:1', keys: ['person_nationalities:1'], text: '東晉' },
      ),
    ).rejects.toThrow(FieldInputError);
  });

  it('undoing a cleared authority row restores it rather than adding a copy', async () => {
    const fake = store();
    const original: RepeatableRow = {
      key: 'person_origins:4',
      keys: ['person_origins:4'],
      text: '河東',
    };
    const cleared: RepeatableRow = {
      key: 'person_origins:4',
      keys: ['person_origins:4'],
      text: '',
    };
    await writeRepeatableRow(fake, 'person-51', 'origin', cleared, original);
    expect(fake.sqliteRemoveAssertion).toHaveBeenCalledWith('person-51', 'person_origins:4');

    fake.sqliteRestoreAssertion.mockResolvedValue(true);
    expect(await writeRepeatableRow(fake, 'person-51', 'origin', original, cleared)).toBe(true);
    expect(fake.sqliteRestoreAssertion).toHaveBeenCalledWith('person-51', 'person_origins:4');
    expect(fake.sqliteAddPersonLabel).not.toHaveBeenCalled();
  });

  it('undoing a cleared row of your own adds it back', async () => {
    const fake = store();
    const original: RepeatableRow = {
      key: 'person_origins:5',
      keys: ['person_origins:5'],
      text: '建康',
    };
    expect(
      await writeRepeatableRow(fake, 'person-51', 'origin', original, {
        key: 'person_origins:5',
        text: '',
      }),
    ).toBe(true);
    expect(fake.sqliteAddPersonLabel).toHaveBeenCalledWith({
      entityId: 'person-51',
      kind: 'origin',
      text: '建康',
    });
    expect(original.key).toBe('person_offices:9');
  });
});

describe('a value stored more than once', () => {
  const nationality = (key: string, source: string) => ({
    key,
    element: 'nationality',
    value: '唐',
    origin: 'authority' as const,
    source,
    status: 'active' as const,
    ref: 'wikidata:Q9683',
  });

  it('is one row that holds every copy', () => {
    const rows = repeatableRows(
      entity({
        assertions: [
          nationality('person_nationalities:75', 'Norbert:dynasty:唐'),
          nationality('person_nationalities:76', 'NORBERT'),
        ],
      }),
      'dynasty',
    );
    expect(rows.map((row) => [row.text, row.keys])).toEqual([
      ['唐', ['person_nationalities:75', 'person_nationalities:76']],
      ['', []],
    ]);
  });

  it('renames one copy, removes the others, and undo brings them back', async () => {
    const fake = {
      sqliteRenamePersonLabel: jest.fn().mockResolvedValue('renamed'),
      sqliteRemoveAssertion: jest.fn().mockResolvedValue(true),
      sqliteRestoreAssertion: jest.fn().mockResolvedValue(true),
    };
    const store = fake as unknown as EntityFieldStore;
    const before: RepeatableRow = { key: 'a:1', keys: ['a:1', 'a:2'], text: '唐' };
    const after: RepeatableRow = { key: 'a:1', keys: ['a:1'], text: '周' };

    await writeRepeatableRow(store, 'person-51', 'dynasty', after, before);
    expect(fake.sqliteRemoveAssertion.mock.calls).toEqual([['person-51', 'a:2']]);
    expect(fake.sqliteRestoreAssertion).not.toHaveBeenCalled();

    await writeRepeatableRow(store, 'person-51', 'dynasty', before, after);
    expect(fake.sqliteRestoreAssertion.mock.calls).toEqual([['person-51', 'a:2']]);
  });
});
