import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { valueProvenance } from './reviewRows';

const row = (id: number, value: string, source: string | null) => ({
  key: `entity_names:${id}`,
  element: 'persName',
  value,
  origin: 'authority',
  source,
  status: 'active',
});

const person = (fullNameSource: string | null) =>
  ({
    nameEntries: [
      { text: '李淳風', lang: null, type: 'primary' },
      { text: '淳風', lang: null, type: 'given' },
      { text: '李', lang: null, type: 'family' },
    ],
    assertions: [row(1, '李淳風', fullNameSource), row(2, '淳風', 'NORBERT'), row(3, '李', null)],
  }) as unknown as EntitySummary;

it('credits a split family name to the authority that gave the rest', () => {
  expect(valueProvenance(person('NORBERT'), 'name', '李', []).sources).toEqual(['NORBERT']);
});

it('leaves it uncredited when that authority did not give the full name', () => {
  expect(valueProvenance(person('CBDB'), 'name', '李', []).sources).toEqual([]);
});
