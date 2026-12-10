import type { EntitySummary } from '../../../../../packages/cwrc-leafwriter/src/autoTagging/entityOps';
import {
  joinReadingValues,
  readingDateFormatFor,
  readingDateLine,
  readingNameLines,
  readingNobleTitles,
  readingPrimaryName,
  readingRomanizedName,
  readingSubtitle,
  TIBETAN_LIST_SEPARATOR,
} from './readingCard';

const asIs = readingDateFormatFor('en');
const zh = readingDateFormatFor('zh-Hant');
const ja = readingDateFormatFor('ja');

const entity = (overrides: Partial<EntitySummary>): EntitySummary =>
  ({
    id: 'person-51',
    kind: 'person',
    names: ['郭璞'],
    nameEntries: [{ text: '郭璞', lang: 'zh', type: 'primary' }],
    romanized: 'Guo Pu',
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

describe('readingDateLine', () => {
  it('prints an exact year span', () => {
    expect(readingDateLine(entity({ startYear: 276, endYear: 324 }), asIs)).toBe('276–324');
  });

  it('prints a floruit span from the stored work date', () => {
    expect(
      readingDateLine(
        entity({
          startYear: 276,
          endYear: 324,
          workDate: { startYear: 276, endYear: 324, startPrecision: 'fl.', endPrecision: 'fl.' },
        }),
        asIs,
      ),
    ).toBe('fl. 276–324');
  });

  it('prefixes a birth qualifier and leaves an unqualified death plain', () => {
    expect(
      readingDateLine(
        entity({
          startYear: 276,
          endYear: 324,
          assertions: [
            {
              key: 'birth-authority',
              element: 'birth',
              value: '200',
              origin: 'authority',
              source: 'cbdb',
              status: 'active',
              precision: 'b.',
              ref: null,
            },
            {
              key: 'birth-user',
              element: 'birth',
              value: '276',
              origin: 'user',
              source: null,
              status: 'active',
              precision: 'b. ca.',
              ref: null,
            },
          ],
        }),
        asIs,
      ),
    ).toBe('b. ca. 276–324');
  });

  it('labels both ends when the qualifiers differ', () => {
    expect(
      readingDateLine(
        entity({
          startYear: 276,
          endYear: 324,
          assertions: [
            {
              key: 'birth',
              element: 'birth',
              value: '276',
              origin: 'user',
              source: null,
              status: 'active',
              precision: 'b. ca.',
              ref: null,
            },
            {
              key: 'death',
              element: 'death',
              value: '324',
              origin: 'user',
              source: null,
              status: 'active',
              precision: 'd.',
              ref: null,
            },
          ],
        }),
        asIs,
      ),
    ).toBe('b. ca. 276–d. 324');
  });

  it('returns null when both years are missing', () => {
    expect(readingDateLine(entity({}), asIs)).toBeNull();
    expect(readingSubtitle(entity({}), null)).toBeNull();
  });
});

describe('reading sections', () => {
  it('returns no name lines and no noble titles when those fields are empty', () => {
    const record = entity({
      nameEntries: [
        { text: '郭璞', lang: 'zh', type: 'primary' },
        { text: 'Guo Pu', lang: 'zh-Latn', type: 'romanization' },
      ],
    });
    expect(readingNameLines(record)).toEqual([]);
    expect(readingNobleTitles(record)).toEqual([]);
  });

  it('groups courtesy and art names and keeps the canonical order', () => {
    expect(
      readingNameLines(
        entity({
          nameEntries: [
            { text: '郭璞', lang: 'zh', type: 'primary' },
            { text: '水府仙伯', lang: 'zh', type: 'art' },
            { text: '景純', lang: 'zh', type: 'courtesy' },
          ],
        }),
      ),
    ).toEqual([
      { type: 'courtesy', values: [{ text: '景純', lang: 'zh' }] },
      { type: 'art', values: [{ text: '水府仙伯', lang: 'zh' }] },
    ]);
  });

  it('puts the first nationality after the dates', () => {
    const record = entity({ startYear: 276, endYear: 324, nationalities: ['東晉', '西晉'] });
    expect(readingSubtitle(record, '276–324')).toBe('276–324 · 東晉');
  });
});

const birth = (precision: string) => ({
  key: 'birth',
  element: 'birth',
  value: '',
  origin: 'user' as const,
  source: null,
  status: 'active' as const,
  precision,
  ref: null,
});

describe('readingDateLine in other date formats', () => {
  it('writes Chinese dates with 年, ～, and 前 before 1 CE', () => {
    expect(readingDateLine(entity({ startYear: 276, endYear: 324 }), zh)).toBe('276～324年');
    // Astronomical -550 is 551 BCE in traditional counting.
    expect(readingDateLine(entity({ startYear: -550, endYear: -478 }), zh)).toBe('前551～前479年');
  });

  it('keeps circa inside a Chinese span and words a lone year', () => {
    const circa = entity({ startYear: 276, endYear: 324, assertions: [birth('b. ca.')] });
    expect(readingDateLine(circa, zh)).toBe('約276～324年');
    expect(readingDateLine(entity({ startYear: 276 }), zh)).toBe('生於276年');
    expect(readingDateLine(entity({ startYear: 276, assertions: [birth('b. ca.')] }), zh)).toBe(
      '生於約276年',
    );
  });

  it('uses the Japanese death word and the floruit word', () => {
    expect(readingDateLine(entity({ endYear: 1616 }), ja)).toBe('没於1616年');
    expect(
      readingDateLine(
        entity({
          workDate: { startYear: 276, endYear: 324, startPrecision: 'fl.', endPrecision: 'fl.' },
        }),
        zh,
      ),
    ).toBe('活躍於276～324年');
  });

  it('marks a lone year on a person but not on a place', () => {
    expect(readingDateLine(entity({ endYear: 324 }), asIs)).toBe('d. 324');
    expect(readingDateLine(entity({ kind: 'place', startYear: 1368 }), asIs)).toBe('1368');
  });
});

describe('reading names', () => {
  it('lists untyped names, stored family and given names, and later romanizations', () => {
    const record = entity({
      names: ['夏目漱石'],
      romanized: 'Natsume Sōseki',
      familyName: '夏目',
      givenName: '漱石',
      nameEntries: [
        { text: '夏目漱石', lang: 'ja', type: null },
        { text: 'Natsume Sōseki', lang: 'ja-Latn', type: 'romanization' },
        { text: 'Natume Sôseki', lang: 'ja-Latn', type: 'romanization' },
        { text: '夏目金之助', lang: 'ja', type: null },
      ],
    });
    expect(readingPrimaryName(record)).toEqual({ text: '夏目漱石', lang: 'ja' });
    expect(readingRomanizedName(record)).toEqual({ text: 'Natsume Sōseki', lang: 'ja-Latn' });
    expect(readingNameLines(record)).toEqual([
      { type: 'family', values: [{ text: '夏目', lang: 'ja' }] },
      { type: 'given', values: [{ text: '漱石', lang: 'ja' }] },
      { type: 'romanization', values: [{ text: 'Natume Sôseki', lang: 'ja-Latn' }] },
      { type: 'unclassified', values: [{ text: '夏目金之助', lang: 'ja' }] },
    ]);
  });

  it('keeps the language tag of Tibetan names', () => {
    const record = entity({
      names: ['ཙོང་ཁ་པ'],
      romanized: 'tsong kha pa',
      nameEntries: [
        { text: 'ཙོང་ཁ་པ', lang: 'bo', type: 'primary' },
        { text: 'tsong kha pa', lang: 'bo-Latn', type: 'romanization' },
        { text: 'བློ་བཟང་གྲགས་པ', lang: 'bo', type: 'dharma' },
      ],
    });
    expect(readingNameLines(record)).toEqual([
      { type: 'dharma', values: [{ text: 'བློ་བཟང་གྲགས་པ', lang: 'bo' }] },
    ]);
  });
});

describe('joining values', () => {
  it('uses 、 for Chinese and kana-only Japanese, and a comma for Latin or mixed lists', () => {
    expect(joinReadingValues(['景純', '水府仙伯'])).toBe('景純、水府仙伯');
    expect(joinReadingValues(['さくら', 'もも'])).toBe('さくら、もも');
    expect(joinReadingValues(['Guo Pu', 'Kuo P’u'])).toBe('Guo Pu, Kuo P’u');
    expect(joinReadingValues(['郭璞', 'Guo Pu', 'Kuo P’u'])).toBe('郭璞, Guo Pu, Kuo P’u');
  });

  it('uses the shad between Tibetan values', () => {
    expect(joinReadingValues(['ཙོང་ཁ་པ', 'རྗེ་རིན་པོ་ཆེ'])).toBe(
      `ཙོང་ཁ་པ${TIBETAN_LIST_SEPARATOR}རྗེ་རིན་པོ་ཆེ`,
    );
  });

  it('joins CJK noble-title parts without spaces and others with spaces', () => {
    const record = entity({
      nobleTitles: [
        { fief: '琅邪', posthumousName: null, title: '王' },
        { fief: 'Bavaria', posthumousName: null, title: 'Duke' },
      ] as never,
    });
    expect(readingNobleTitles(record)).toEqual(['琅邪王', 'Bavaria Duke']);
  });
});
