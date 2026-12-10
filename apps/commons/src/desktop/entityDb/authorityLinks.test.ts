import { authorityLookupUrl } from './authorityLinks';

describe('authorityLookupUrl', () => {
  it('links BDRC ids, with or without the bdr: prefix', () => {
    expect(authorityLookupUrl({ type: 'BDRC', value: 'P64' })).toBe(
      'https://library.bdrc.io/show/bdr:P64',
    );
    expect(authorityLookupUrl({ type: 'bdrc', value: 'bdr:P64' })).toBe(
      'https://library.bdrc.io/show/bdr:P64',
    );
  });

  it('links numeric NDL name-authority ids and leaves other values plain', () => {
    expect(authorityLookupUrl({ type: 'ndl', value: '00054222' })).toBe(
      'https://id.ndl.go.jp/auth/ndlna/00054222',
    );
    expect(authorityLookupUrl({ type: 'ndl', value: 'not-an-id' })).toBeNull();
  });

  it('still links the earlier sources and leaves unknown types plain', () => {
    expect(authorityLookupUrl({ type: 'wikidata', value: 'q42' })).toBe(
      'https://www.wikidata.org/wiki/Q42',
    );
    expect(authorityLookupUrl({ type: 'chgis', value: 'hvd_1' })).toBeNull();
  });
});
