import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { columnCellText, sortEntities } from './databaseListColumns';

const entity = (overrides: Partial<EntitySummary>): EntitySummary =>
  ({
    id: 'entity-1',
    kind: 'person',
    names: ['漢字'],
    nameEntries: [],
    romanized: null,
    description: null,
    authorities: [],
    familyName: null,
    givenName: null,
    startYear: null,
    endYear: null,
    workDate: null,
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

describe('columnCellText', () => {
  it('puts dates in their own cell and leaves the cell empty when both years are missing', () => {
    expect(
      columnCellText(
        entity({ names: ['郭璞'], romanized: 'Guo Pu', startYear: 276, endYear: 324 }),
        'dates',
      ),
    ).toBe('276–324');
    expect(columnCellText(entity({ names: ['郭璞'] }), 'dates')).toBe('');
    expect(columnCellText(entity({ names: ['郭璞'], romanized: 'Guo Pu' }), 'name')).toBe('郭璞');
    expect(columnCellText(entity({ names: ['郭璞'], romanized: 'Guo Pu' }), 'romanized')).toBe(
      'Guo Pu',
    );
  });

  it('shows the first authority id', () => {
    expect(
      columnCellText(
        entity({
          authorities: [
            { type: 'cbdb', value: 'A013851' },
            { type: 'wikidata', value: 'Q765572' },
          ],
        }),
        'authority',
      ),
    ).toBe('A013851');
  });
});

describe('sortEntities', () => {
  const guo = entity({ id: 'guo', names: ['郭璞'], startYear: 276, endYear: 324 });
  const wang = entity({ id: 'wang', names: ['王錫'], startYear: 499, endYear: 534 });
  const cao = entity({ id: 'cao', names: ['曹志'] });

  it('sorts dates ascending and keeps empty dates last', () => {
    expect(sortEntities([cao, wang, guo], 'dates', 'asc').map((item) => item.id)).toEqual([
      'guo',
      'wang',
      'cao',
    ]);
  });

  it('sorts dates descending without pulling empty dates to the top', () => {
    expect(sortEntities([cao, guo, wang], 'dates', 'desc').map((item) => item.id)).toEqual([
      'wang',
      'guo',
      'cao',
    ]);
  });

  it('sorts names ascending', () => {
    const named = [entity({ id: 'b', names: ['Beta'] }), entity({ id: 'a', names: ['Alpha'] })];
    expect(sortEntities(named, 'name', 'asc').map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('keeps empty text cells last in both directions and preserves their order', () => {
    const a = entity({ id: 'a', romanized: 'Alpha' });
    const b = entity({ id: 'b', romanized: 'beta' });
    const none1 = entity({ id: 'n1' });
    const none2 = entity({ id: 'n2' });
    const list = [none1, b, none2, a];
    expect(sortEntities(list, 'romanized', 'asc').map((item) => item.id)).toEqual([
      'a',
      'b',
      'n1',
      'n2',
    ]);
    expect(sortEntities(list, 'romanized', 'desc').map((item) => item.id)).toEqual([
      'b',
      'a',
      'n1',
      'n2',
    ]);
  });

  it('compares numbers in text numerically and does not mutate the input', () => {
    const list = [
      entity({ id: 'ten', authorities: [{ type: 'cbdb', value: '10' }] }),
      entity({ id: 'two', authorities: [{ type: 'cbdb', value: '2' }] }),
    ];
    expect(sortEntities(list, 'authority', 'asc').map((item) => item.id)).toEqual(['two', 'ten']);
    expect(list.map((item) => item.id)).toEqual(['ten', 'two']);
  });
});
