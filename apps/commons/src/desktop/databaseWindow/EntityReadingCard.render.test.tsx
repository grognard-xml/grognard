import { fireEvent, render, screen } from '@testing-library/react';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { EntityReadingCard } from './EntityReadingCard';

jest.mock('react-i18next', () => {
  const t = (key: string) => key.split('.').pop()!;
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) };
});

const point = (id: number, value: string, source: string) => ({
  key: `place_locations:${id}`,
  element: 'geo',
  value,
  source,
  origin: 'authority',
  status: 'active',
});

const place = {
  id: 'place-a',
  kind: 'place',
  names: ['蜀郡'],
  nameEntries: [{ text: '蜀郡', lang: null, type: 'primary' }],
  authorities: [],
  nationalities: [],
  placesOfOrigin: [],
  roles: [],
  authors: [],
  nobleTitles: [],
  location: { lat: 30.650385, lon: 104.077995, source: 'CBDB' },
  assertions: [point(1, '30.650385 104.077995', 'CBDB'), point(2, '30.666 104.0754', 'CHGIS')],
} as unknown as EntitySummary;

it('offers the shown coordinates once, beside them, and lists only the others', () => {
  const onReview = jest.fn();
  render(<EntityReadingCard entity={place} onReview={onReview} />);
  expect(screen.getAllByText('30.6504, 104.0780')).toHaveLength(1);
  expect(screen.getByText('30.6660, 104.0754')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'review_accept: 30.650385 104.077995' }));
  expect(onReview).toHaveBeenCalledWith(
    'accept',
    expect.objectContaining({ keys: ['place_locations:1'] }),
  );
});

it('decides names and nationalities where they are shown, without listing them again', () => {
  const stored = (key: string, element: string, value: string) => ({
    ...point(0, value, 'CBDB'),
    key,
    element,
  });
  const person = {
    ...place,
    kind: 'person',
    location: undefined,
    names: ['李淳風', '淳風'],
    nameEntries: [
      { text: '李淳風', lang: null, type: 'primary' },
      { text: '淳風', lang: null, type: 'given' },
    ],
    nationalities: ['唐'],
    assertions: [
      stored('entity_names:1', 'persName', '李淳風'),
      stored('entity_names:2', 'persName', '淳風'),
      stored('person_nationalities:1', 'nationality', '唐朝'),
    ],
  } as unknown as EntitySummary;
  render(<EntityReadingCard entity={person} onReview={jest.fn()} />);
  for (const value of ['李淳風', '淳風', '唐']) {
    expect(screen.getAllByRole('button', { name: `review_accept: ${value}` })).toHaveLength(1);
  }
  expect(screen.queryByText('review_heading')).toBeNull();
});
