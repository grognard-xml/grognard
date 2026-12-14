import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { reviewRows } from './reviewRows';

const row = (
  key: string,
  element: string,
  value: string,
  source: string,
  origin = 'authority',
) => ({
  key,
  element,
  value,
  source,
  origin,
  status: 'active',
});

const person = (assertions: ReturnType<typeof row>[]) =>
  ({ kind: 'person', assertions }) as unknown as EntitySummary;

it('offers one choice for a value two authorities agree on', () => {
  const { pending } = reviewRows(
    person([
      row('person_nationalities:1', 'nationality', '唐', 'CBDB'),
      row('person_nationalities:2', 'nationality', '唐朝', 'DILA'),
    ]),
  );
  expect(pending).toMatchObject([
    {
      value: '唐',
      sources: ['CBDB', 'DILA'],
      keys: ['person_nationalities:1', 'person_nationalities:2'],
    },
  ]);
});

it('stops asking about the other authority once one copy is accepted', () => {
  const { pending } = reviewRows(
    person([
      row('entity_dates:1', 'birth', '602', 'CBDB', 'user'),
      row('entity_dates:2', 'birth', '602', 'DILA'),
      row('entity_dates:3', 'death', '670', 'DILA'),
    ]),
  );
  expect(pending.map((item) => item.field)).toEqual(['death']);
});
