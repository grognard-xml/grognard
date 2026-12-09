import { countUnlinkedPedbEntities, proposalSourceIds } from './synchronizedMirror';

const projectStore = (ids: string[], mappings: Record<string, string>, sqlCount?: number) =>
  ({
    hasSqliteDatabase: async () => true,
    sqliteCountUnlinked: async () => sqlCount ?? null,
    sqliteEntityIds: async () => ids,
    sqliteListAllCentralMappings: async () =>
      Object.entries(mappings).map(([projectEntityId, centralId]) => ({
        projectEntityId,
        centralId,
      })),
  }) as never;

const centralStore = (ids: string[] | null) => ({ sqliteEntityIds: async () => ids }) as never;

describe('countUnlinkedPedbEntities', () => {
  it('uses the cheap SQL count when no options are given', async () => {
    expect(await countUnlinkedPedbEntities(projectStore(['a', 'b'], { a: 'c1' }, 7), 'u')).toBe(7);
  });

  it('counts entities without a mapping', async () => {
    expect(await countUnlinkedPedbEntities(projectStore(['a', 'b'], { a: 'c1' }), 'u')).toBe(1);
  });

  it('counts a mapping to a missing central entity as unlinked', async () => {
    const count = await countUnlinkedPedbEntities(
      projectStore(['a', 'b'], { a: 'c1', b: 'gone' }),
      'u',
      { centralStore: centralStore(['c1']) },
    );
    expect(count).toBe(1);
  });

  it('does not count entities already listed as proposals', async () => {
    const count = await countUnlinkedPedbEntities(projectStore(['a', 'b', 'c'], { a: 'c1' }), 'u', {
      proposalSourceIds: new Set(['b']),
    });
    expect(count).toBe(1);
  });

  it('falls back to "has a mapping" when central cannot be listed', async () => {
    const count = await countUnlinkedPedbEntities(projectStore(['a', 'b'], { a: 'gone' }), 'u', {
      centralStore: centralStore(null),
    });
    expect(count).toBe(1);
  });

  it('is zero without a SQLite database', async () => {
    const store = { hasSqliteDatabase: async () => false } as never;
    expect(await countUnlinkedPedbEntities(store, 'u')).toBe(0);
  });
});

describe('proposalSourceIds', () => {
  it('collects source ids and ignores blank or malformed rows', () => {
    const jsonl = '{"sourceId":"a","reason":"x"}\n\nnot json\n{"sourceId":"b"}\n{"other":1}\n';
    expect([...proposalSourceIds(jsonl)].sort()).toEqual(['a', 'b']);
  });
});
