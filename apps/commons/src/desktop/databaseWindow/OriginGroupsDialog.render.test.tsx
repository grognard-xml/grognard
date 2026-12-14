import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OriginGroupsDialog, type OriginGroupsStore } from './OriginGroupsDialog';

jest.mock('react-i18next', () => {
  const t = (key: string) => key.split('.').pop()!;
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) };
});
jest.mock('react-window', () => ({
  List: ({ rowComponent: Row, rowCount, rowProps }: Record<string, never>) => (
    <>
      {Array.from({ length: rowCount }, (_, index) => (
        <Row key={index} index={index} style={{}} {...rowProps} />
      ))}
    </>
  ),
}));
jest.mock(
  '../../../../../packages/cwrc-leafwriter/src/autoTagging/mapView/PlaceComparisonMap',
  () => ({ PlaceComparisonMap: () => null }),
);

const choice = {
  name: '河東郡',
  places: [{ source: 'CHGIS', id: '1', name: '河東郡', level: '郡' }],
};

it('links the ticked people of a group to the chosen place', async () => {
  const sqliteOriginGroups = jest.fn(async (request: { op: string }) => {
    if (request.op === 'list') return { groups: [{ label: '河東', nationality: '唐', count: 2 }] };
    if (request.op === 'members')
      return {
        members: [
          { rowIds: [1, 3], entityId: 'a', name: '柳宗元', startYear: 773, endYear: 819 },
          { rowIds: [2], entityId: 'b', name: '裴度', startYear: 765, endYear: 839 },
        ],
      };
    return { changed: 1 };
  });
  const store = {
    sqliteOriginGroups,
    sqliteSearchPlaces: jest.fn().mockResolvedValue([choice]),
    sqlitePlaceForAuthority: jest.fn().mockResolvedValue('place-a'),
    sqliteCreatePopulated: jest.fn(),
  } as unknown as OriginGroupsStore;
  const onClose = jest.fn();
  render(<OriginGroupsDialog open store={store} places={[]} lang="zh" onClose={onClose} />);

  fireEvent.click(await screen.findByRole('radio', { name: /河東郡/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /裴度/ }));
  fireEvent.click(screen.getByRole('button', { name: 'origin_groups_link' }));

  await waitFor(() =>
    expect(sqliteOriginGroups).toHaveBeenCalledWith({
      op: 'link',
      rowIds: [1, 3],
      placeId: 'place-a',
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'origin_groups_close' })).not.toHaveProperty(
      'disabled',
      true,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'origin_groups_close' }));
  expect(onClose).toHaveBeenCalledWith(true);
});
