import { previewAutoCleanFindings } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/hygiene';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import type { EntityStore } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityStore';
import {
  backfillEntitiesSqlite,
  describeBackfillOperations,
  selectBackfillOperations,
  type BackfillOperation,
} from '../../../../../packages/cwrc-leafwriter/src/autoTagging/sqliteAuthorityBackfill';
import { reviewRows } from './reviewRows';
import * as applyModule from '../../../../../packages/cwrc-leafwriter/src/autoTagging/hygiene/apply';

const person = (overrides: Partial<EntitySummary> = {}): EntitySummary => ({
  id: 'p1',
  kind: 'person',
  names: overrides.names ?? ['李淳風'],
  nameEntries: overrides.nameEntries ?? [{ text: '李淳風', lang: 'zh-Hant', type: 'primary' }],
  romanized: overrides.romanized ?? null,
  description: null,
  authorities: overrides.authorities ?? [],
  familyName: overrides.familyName ?? null,
  givenName: overrides.givenName ?? null,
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
});

describe('curation previews', () => {
  it('turns a joinable romanization into a before-and-after line without writing', () => {
    const writer = jest.spyOn(applyModule, 'applyHygieneFinding');
    const lines = previewAutoCleanFindings(
      [
        person({
          familyName: '李',
          givenName: '淳風',
          romanized: 'Li Chun Feng',
          nameEntries: [
            { text: '李淳風', lang: 'zh-Hant', type: 'primary' },
            { text: 'Li Chun Feng', lang: 'zh-Latn', type: 'romanization' },
          ],
        }),
      ],
      'zh-Hant',
    );
    expect(lines.map((finding) => finding.proposal)).toEqual([
      { action: 'setRomanized', text: 'Li Chunfeng' },
    ]);
    expect(writer).not.toHaveBeenCalled();
    writer.mockRestore();
  });

  it('records a backfill patch and does not call the writer', async () => {
    const patch = jest.fn();
    const store = {
      sqliteEntitySummary: async () => ({
        id: 'person-1',
        kind: 'person',
        names: [{ text: '郭璞', nameType: 'primary', status: 'active' }],
        authorities: [{ type: 'CBDB', value: '123' }],
        familyName: '郭',
        givenName: '璞',
      }),
      sqliteApplyAuthorityBackfillPatch: patch,
      sqliteFindByAuthority: async () => null,
      sqliteAttachAuthority: async () => false,
      sqliteSetUserDate: async () => undefined,
      sqliteTombstoneNames: async () => 0,
      sqliteSetRomanizedName: async () => undefined,
      sqliteAddName: async () => ({}),
      sqliteCreatePopulated: async () => ({}),
      sqliteMerge: async () => ({ keepId: '', remap: {}, centralConflicts: [] }),
      sqlitePanelSummaries: async () => [],
    } as unknown as EntityStore;

    const result = await backfillEntitiesSqlite(store, {
      entityIds: ['person-1'],
      collect: true,
      liveWikidata: false,
      expandWikidataWorks: false,
      lookupPackRowsByIds: async (packId) => {
        if (packId !== 'cbdb-persons') return '';
        return JSON.stringify({
          source: 'CBDB',
          authorityId: '123',
          kind: 'person',
          primaryName: '郭璞',
          searchStrings: ['郭璞'],
          names: [{ text: '景純', type: 'courtesy', lang: 'zh' }],
        });
      },
    });

    expect(patch).not.toHaveBeenCalled();
    expect(result.operations?.some((operation) => operation.kind === 'patch')).toBe(true);
    const recorded = result.operations?.find((operation) => operation.kind === 'patch');
    expect(recorded?.kind === 'patch' && recorded.input.names).toEqual(
      expect.arrayContaining([expect.objectContaining({ text: '景純' })]),
    );
  });

  it('drops one unticked value from a patch and keeps the rest', () => {
    const operations: BackfillOperation[] = [
      {
        kind: 'patch',
        input: {
          entityId: 'person-1',
          names: [
            { text: '景純', nameType: 'courtesy', source: 'CBDB:123' },
            { text: '郭弘農', nameType: 'variant', source: 'CBDB:123' },
          ],
          offices: [{ label: '尚書郎', source: 'CBDB:123' }],
        },
      },
      { kind: 'attach', entityId: 'person-1', type: 'wikidata', value: 'Q123' },
    ];
    const lines = describeBackfillOperations(operations);
    expect(lines.map((line) => line.id)).toEqual(['0:names:0', '0:names:1', '0:offices:0', '1:*']);

    const kept = selectBackfillOperations(operations, new Set(['0:names:1', '1:*']));
    expect(kept).toHaveLength(1);
    expect(kept[0]?.kind === 'patch' && kept[0].input.names?.map((name) => name.text)).toEqual([
      '景純',
    ]);
    expect(kept[0]?.kind === 'patch' && kept[0].input.offices).toHaveLength(1);
    // The stored list is not changed: Cancel and reopen shows it whole.
    expect(operations[0]?.kind === 'patch' && operations[0].input.names).toHaveLength(2);
  });

  it('drops a patch with nothing left, and every write to an unticked new record', () => {
    const operations: BackfillOperation[] = [
      { kind: 'create', input: { id: 'office-new', kind: 'office', names: [{ text: '尚書令' }] } },
      { kind: 'patch', input: { entityId: 'office-new', offices: [] } },
      { kind: 'attach', entityId: 'office-new', type: 'cbdb', value: '9' },
      {
        kind: 'patch',
        input: { entityId: 'person-1', offices: [{ label: '侍中', source: 'CBDB:1' }] },
      },
    ] as BackfillOperation[];
    expect(selectBackfillOperations(operations, new Set(['0:*', '3:offices:0']))).toEqual([]);
  });

  it('lists only authority values that belong to the record kind', () => {
    const rows = reviewRows(
      person({
        kind: 'place',
        assertions: [
          {
            key: 'entity_dates:1',
            element: 'birth',
            value: '-0551',
            origin: 'authority',
            source: 'CBDB:1',
            status: 'active',
            ref: null,
          },
          {
            key: 'place_locations:2',
            element: 'geo',
            value: '34.5 112.4',
            origin: 'authority',
            source: 'CHGIS:3',
            status: 'active',
            ref: null,
          },
          {
            key: 'place_locations:3',
            element: 'geo',
            value: '34.5 112.4',
            origin: 'authority',
            source: 'TGAZ:4',
            status: 'active',
            ref: null,
          },
          {
            key: 'entity_names:4',
            element: 'placeName',
            value: '洛陽',
            origin: 'user',
            source: null,
            status: 'active',
            ref: null,
          },
          {
            key: 'entity_names:5',
            element: 'placeName',
            value: '雒陽',
            origin: 'authority',
            source: 'CHGIS:3',
            status: 'rejected',
            ref: null,
          },
        ],
      }),
    );
    expect(rows.pending).toEqual([
      expect.objectContaining({
        field: 'coordinates',
        keys: ['place_locations:2', 'place_locations:3'],
        sources: ['CHGIS', 'TGAZ'],
        acceptMode: 'geo',
      }),
    ]);
    expect(rows.rejected).toEqual([expect.objectContaining({ field: 'name', value: '雒陽' })]);
  });
});
