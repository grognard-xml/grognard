import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { authorityDedupeKey, normalizeAuthorityValue } from './authorityValues';
import { EntitySqliteRepository } from './repository';
import { applyEntityDbMigrations } from './schema';
import { importEntitiesXml } from './xmlCodec';

interface AuthorityRow {
  type: string;
  value: string;
  status: string;
}

const authorityRows = async (
  repository: EntitySqliteRepository,
  entityId: string,
): Promise<AuthorityRow[]> =>
  (await repository.backend.all(
    `SELECT authority_type AS type, authority_value AS value, status
       FROM entity_authorities
       WHERE entity_id = ? AND authority_type <> 'grognard-central'
       ORDER BY id`,
    [entityId],
  )) as AuthorityRow[];

describe('normalizeAuthorityValue', () => {
  it('reduces Wikidata URLs to the Q-id and VIAF URLs to the number', () => {
    expect(normalizeAuthorityValue('wikidata', 'http://www.wikidata.org/entity/Q13544596')).toBe(
      'Q13544596',
    );
    expect(normalizeAuthorityValue('Wikidata', 'https://www.wikidata.org/wiki/q42/')).toBe('Q42');
    expect(normalizeAuthorityValue('VIAF', 'http://viaf.org/viaf/42920649')).toBe('42920649');
    expect(normalizeAuthorityValue('CBDB', ' 12009 ')).toBe('12009');
  });

  it('gives the same key to both spellings of one id', () => {
    expect(authorityDedupeKey('wikidata', 'http://www.wikidata.org/entity/Q1')).toBe(
      authorityDedupeKey('Wikidata', 'Q1'),
    );
  });
});

describe('authority ids are stored once', () => {
  it('createPopulatedEntity keeps one row when the same id is given twice', async () => {
    const repository = await EntitySqliteRepository.open();
    await repository.createPopulatedEntity({
      id: 'person-cai-kuo',
      kind: 'person',
      authorities: [
        { type: 'Wikidata', value: 'Q13544596' },
        { type: 'wikidata', value: 'http://www.wikidata.org/entity/Q13544596' },
      ],
    });
    expect(await authorityRows(repository, 'person-cai-kuo')).toEqual([
      { type: 'Wikidata', value: 'Q13544596', status: 'active' },
    ]);
    await repository.close();
  });

  it('a merge does not add a second spelling of an id the kept entity has', async () => {
    const repository = await EntitySqliteRepository.open();
    await repository.createPopulatedEntity({
      id: 'person-keep',
      kind: 'person',
      authorities: [{ type: 'Wikidata', value: 'Q13544596' }],
    });
    await repository.createEntity({ id: 'person-drop', kind: 'person' });
    const now = new Date().toISOString();
    // A row written before normalization: lower-case type, URL value.
    await repository.backend.run(
      `INSERT INTO entity_authorities
           (entity_id, authority_type, authority_value, origin, source, status, created_at, updated_at)
         VALUES ('person-drop', 'wikidata', 'http://www.wikidata.org/entity/Q13544596',
                 'authority', NULL, 'active', ?, ?)`,
      [now, now],
    );
    await repository.mergeEntities('person-keep', ['person-drop']);
    expect(await authorityRows(repository, 'person-keep')).toEqual([
      { type: 'Wikidata', value: 'Q13544596', status: 'active' },
    ]);
    await repository.close();
  });

  it('the XML import stores each id once, as the legacy database spelled them twice', async () => {
    const xml = readFileSync(join(__dirname, 'fixtures/legacy-entities.xml'), 'utf8');
    const repository = await EntitySqliteRepository.open();
    await importEntitiesXml(repository, xml);
    expect(await authorityRows(repository, 'person-15c11780-fa79-4bca-ab5a-cdcb2da3a4a4')).toEqual([
      { type: 'Wikidata', value: 'Q120698544', status: 'active' },
    ]);
    expect(await authorityRows(repository, 'person-14dde550-de78-4ca1-a7ff-c5d7f6a07c55')).toEqual([
      { type: 'VIAF', value: '42920649', status: 'active' },
    ]);
    // Two different ids stay two rows.
    expect(
      (await authorityRows(repository, 'work-828e5bea-eecd-4e0b-8fe1-b07b137041bc')).map(
        (row) => row.value,
      ),
    ).toEqual(['Q1192857', 'Q28348122']);
    await repository.close();
  });
});

describe('migration 15 (one row per authority id)', () => {
  const seedDuplicates = async (repository: EntitySqliteRepository) => {
    await repository.createEntity({ id: 'person-dup', kind: 'person' });
    await repository.createEntity({ id: 'place-dup', kind: 'place' });
    const now = '2026-01-01T00:00:00.000Z';
    const insert = (entityId: string, type: string, value: string, status = 'active') =>
      repository.backend.run(
        `INSERT INTO entity_authorities
             (entity_id, authority_type, authority_value, origin, source, status, created_at, updated_at)
           VALUES (?, ?, ?, 'authority', NULL, ?, ?, ?)`,
        [entityId, type, value, status, now, now],
      );
    await insert('person-dup', 'CBDB', '12009');
    await insert('person-dup', 'Wikidata', 'http://www.wikidata.org/entity/Q13544596', 'withdrawn');
    await insert('person-dup', 'Wikidata', 'Q13544596');
    await insert('person-dup', 'wikidata', 'http://www.wikidata.org/entity/Q13544596');
    await insert('person-dup', 'VIAF', 'https://viaf.org/viaf/42920649/');
    await insert('person-dup', 'Wikidata', 'Q99');
    // A place whose two spellings of one id each carry a date range.
    const first = await insert('place-dup', 'wikidata', 'http://www.wikidata.org/entity/Q5');
    const second = await insert('place-dup', 'Wikidata', 'Q5');
    for (const [authorityId, from] of [
      [Number(first.lastInsertRowid), 100],
      [Number(second.lastInsertRowid), 100],
      [Number(second.lastInsertRowid), 200],
    ] as const) {
      await repository.backend.run(
        `INSERT INTO place_authority_dates
             (authority_id, from_year, to_year, label, created_at, updated_at)
           VALUES (?, ?, NULL, NULL, ?, ?)`,
        [authorityId, from, now, now],
      );
    }
  };

  it('keeps one active row per id, normalized, and moves place dates to it', async () => {
    const repository = await EntitySqliteRepository.open();
    await seedDuplicates(repository);
    const before = (await repository.backend.get(
      `SELECT revision FROM entities WHERE id = 'person-dup'`,
    )) as { revision: number };

    await repository.backend.exec('PRAGMA user_version = 14');
    await applyEntityDbMigrations(repository.backend);

    expect(await authorityRows(repository, 'person-dup')).toEqual([
      { type: 'CBDB', value: '12009', status: 'active' },
      { type: 'Wikidata', value: 'Q13544596', status: 'active' },
      { type: 'VIAF', value: '42920649', status: 'active' },
      { type: 'Wikidata', value: 'Q99', status: 'active' },
    ]);
    const after = (await repository.backend.get(
      `SELECT revision FROM entities WHERE id = 'person-dup'`,
    )) as { revision: number };
    expect(after.revision).toBe(before.revision + 1);

    const placeRows = await authorityRows(repository, 'place-dup');
    expect(placeRows).toEqual([{ type: 'Wikidata', value: 'Q5', status: 'active' }]);
    const dates = (await repository.backend.all(
      `SELECT d.from_year AS fromYear FROM place_authority_dates d
         JOIN entity_authorities a ON a.id = d.authority_id
         WHERE a.entity_id = 'place-dup' ORDER BY d.from_year`,
    )) as { fromYear: number }[];
    expect(dates.map((row) => row.fromYear)).toEqual([100, 200]);

    const leftover = (await repository.backend.all(
      `SELECT name FROM sqlite_master WHERE name LIKE 'migration15_%'`,
    )) as unknown[];
    expect(leftover).toEqual([]);
    expect(await repository.integrityCheck()).toEqual(['ok']);
    await repository.close();
  });

  it('changes nothing when replayed', async () => {
    const repository = await EntitySqliteRepository.open();
    await seedDuplicates(repository);
    await repository.backend.exec('PRAGMA user_version = 14');
    await applyEntityDbMigrations(repository.backend);
    const rows = await authorityRows(repository, 'person-dup');
    const revision = await repository.backend.get(
      `SELECT revision FROM entities WHERE id = 'person-dup'`,
    );

    await repository.backend.exec('PRAGMA user_version = 14');
    await applyEntityDbMigrations(repository.backend);
    expect(await authorityRows(repository, 'person-dup')).toEqual(rows);
    expect(
      await repository.backend.get(`SELECT revision FROM entities WHERE id = 'person-dup'`),
    ).toEqual(revision);
    await repository.close();
  });
});
