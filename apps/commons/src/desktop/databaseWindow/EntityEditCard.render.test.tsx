import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import { EntityEditCard } from './EntityEditCard';
import { EntityReadingCard } from './EntityReadingCard';
import type { EntityFieldStore } from './entityFieldWriters';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', resolvedLanguage: 'en' },
  }),
}));

jest.mock('../../../../../packages/cwrc-leafwriter/src/autoTagging/SourceBadges', () => ({
  SourceBadges: ({ label }: { label: string }) => <span>badge:{label}</span>,
}));

const person = {
  id: 'person-1',
  kind: 'person',
  names: ['曹志'],
  nameEntries: [
    { text: '曹志', lang: 'zh', type: 'primary' },
    { text: '允恭', lang: 'zh', type: 'courtesy' },
  ],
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
  assertions: [
    {
      key: 'entity_names:2',
      element: 'persName',
      value: '允恭',
      origin: 'authority',
      source: 'cbdb:1',
      status: 'active',
      ref: null,
    },
  ],
} as unknown as EntitySummary;

const renderCard = () => {
  const sqliteAddName = jest.fn().mockResolvedValue({});
  const onReview = jest.fn();
  render(
    <EntityEditCard
      entity={person}
      store={{ sqliteAddName } as unknown as EntityFieldStore}
      resetToken={0}
      onStatus={jest.fn()}
      onSaved={jest.fn().mockResolvedValue(undefined)}
      onUndoable={jest.fn()}
      projectLang="zh"
      onReview={onReview}
    />,
  );
  return { sqliteAddName, onReview };
};

describe('EntityEditCard names', () => {
  it('puts the authority badge, accept, and reject on the name they belong to', () => {
    const { onReview } = renderCard();
    expect(screen.getByText('badge:cbdb')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'LWC.desktop.database_window.review_accept: 允恭' }),
    );
    expect(onReview).toHaveBeenCalledWith(
      'accept',
      expect.objectContaining({ keys: ['entity_names:2'] }),
    );
    // Claimed by the row, so not listed again below.
    expect(screen.queryByText('LWC.desktop.database_window.review_heading')).toBeNull();
  });

  it('adds a name from the empty row with a type picked by typing', async () => {
    const { sqliteAddName } = renderCard();
    const name = screen.getByRole('textbox', {
      name: 'LWC.desktop.sidebar.database.add_name_placeholder',
    });
    fireEvent.change(name, { target: { value: '恭子' } });
    const type = screen.getByRole('combobox', {
      name: 'LWC.desktop.database_window.name_type',
    });
    type.focus();
    fireEvent.change(type, { target: { value: '諡' } });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option'));
    fireEvent.click(screen.getByRole('button', { name: 'LWC.desktop.sidebar.database.add_name' }));
    await waitFor(() =>
      expect(sqliteAddName).toHaveBeenCalledWith(
        expect.objectContaining({ text: '恭子', nameType: 'posthumous' }),
      ),
    );
  });
});

describe('EntityEditCard roles', () => {
  const holder = {
    ...person,
    assertions: [
      {
        key: 'person_offices:1',
        element: 'affiliation',
        value: '尚書',
        origin: 'user',
        source: null,
        status: 'active',
        ref: null,
        link: null,
      },
    ],
  } as unknown as EntitySummary;
  const offices = [{ id: 'office-a', name: '尚書' }];

  const renderRole = (entity: EntitySummary) => {
    const sqliteSetRecordLink = jest.fn().mockResolvedValue(true);
    const onOpenEntity = jest.fn();
    render(
      <EntityEditCard
        entity={entity}
        store={{ sqliteSetRecordLink } as unknown as EntityFieldStore}
        resetToken={0}
        onStatus={jest.fn()}
        onSaved={jest.fn().mockResolvedValue(undefined)}
        onUndoable={jest.fn()}
        projectLang="zh"
        onReview={jest.fn()}
        offices={offices}
        onOpenEntity={onOpenEntity}
      />,
    );
    return { sqliteSetRecordLink, onOpenEntity };
  };

  it('links a text role to an office record chosen from the list', async () => {
    const { sqliteSetRecordLink } = renderRole(holder);
    fireEvent.click(
      screen.getByRole('button', { name: 'LWC.desktop.database_window.link_office: 尚書' }),
    );
    fireEvent.click(screen.getByRole('option', { name: '尚書' }));
    await waitFor(() =>
      expect(sqliteSetRecordLink).toHaveBeenCalledWith({
        entityId: 'person-1',
        keys: ['person_offices:1'],
        recordId: 'office-a',
      }),
    );
  });

  it('opens the office a role is linked to', () => {
    const linked = {
      ...holder,
      assertions: [{ ...holder.assertions[0]!, link: 'office-a' }],
    } as EntitySummary;
    const { onOpenEntity } = renderRole(linked);
    fireEvent.click(screen.getByRole('button', { name: '尚書' }));
    expect(onOpenEntity).toHaveBeenCalledWith('office-a');
  });
});

describe('EntityReadingCard sources', () => {
  it('still names the authority of a value after it is accepted', () => {
    const accepted = {
      ...person,
      assertions: [{ ...person.assertions[0]!, origin: 'user' as const }],
    } as EntitySummary;
    render(<EntityReadingCard entity={accepted} onReview={jest.fn()} />);
    expect(screen.getByText('badge:cbdb')).toBeTruthy();
  });
});

describe('EntityEditCard places of origin', () => {
  const choice = {
    name: '河東郡',
    places: [{ source: 'CHGIS', id: '1', name: '河東郡', level: '郡' }],
  };
  const renderOrigin = () => {
    const store = {
      sqliteAddPersonLabel: jest
        .fn()
        .mockResolvedValue({ status: 'added', key: 'person_origins:1' }),
      sqliteSetRecordLink: jest.fn().mockResolvedValue(true),
      sqliteSearchPlaces: jest.fn().mockResolvedValue([choice]),
      sqlitePlaceForAuthority: jest.fn().mockResolvedValue('place-a'),
    };
    render(
      <EntityEditCard
        entity={{ ...person, assertions: [] } as EntitySummary}
        store={store as unknown as EntityFieldStore}
        resetToken={0}
        onStatus={jest.fn()}
        onSaved={jest.fn().mockResolvedValue(undefined)}
        onUndoable={jest.fn()}
        projectLang="zh"
        onReview={jest.fn()}
      />,
    );
    const field = screen.getByRole('combobox', {
      name: 'LWC.desktop.database_window.add_row',
    });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '河東' } });
    return { store, field };
  };

  it('keeps what is typed as text', async () => {
    const { store, field } = renderOrigin();
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() =>
      expect(store.sqliteAddPersonLabel).toHaveBeenCalledWith({
        entityId: 'person-1',
        kind: 'origin',
        text: '河東',
      }),
    );
    expect(store.sqliteSetRecordLink).not.toHaveBeenCalled();
  });

  it('adds a place the authorities know, and links it', async () => {
    const { store } = renderOrigin();
    fireEvent.click(await screen.findByRole('option', { name: /河東郡/ }));
    await waitFor(() =>
      expect(store.sqliteSetRecordLink).toHaveBeenCalledWith({
        entityId: 'person-1',
        keys: ['person_origins:1'],
        recordId: 'place-a',
      }),
    );
    expect(store.sqlitePlaceForAuthority).toHaveBeenCalledWith(choice);
  });
});
