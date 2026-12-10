jest.mock('nanoid', () => ({ nanoid: () => 'test-id' }));

import SchemaManager from './schemaManager';

describe('SchemaManager.revisionFromRngContent', () => {
  it('changes when the RNG changes after the first 4 KB', () => {
    const prefix = 'x'.repeat(4096);
    const revisionA = SchemaManager.revisionFromRngContent(`${prefix}<define name="p"/>`);
    const revisionB = SchemaManager.revisionFromRngContent(`${prefix}<define name="persName"/>`);

    expect(revisionA).not.toBe(revisionB);
  });

  it('preserves explicit merge markers', () => {
    expect(SchemaManager.revisionFromRngContent('foo grognard-sanmiao-merge v4 bar')).toBe(
      'grognard-sanmiao-merge v4',
    );
  });
});

describe('SchemaManager.canTagContainText', () => {
  const rng = (pContent: string) =>
    new DOMParser().parseFromString(
      `<grammar xmlns="http://relaxng.org/ns/structure/1.0">
        <start><ref name="TEI"/></start>
        <define name="TEI"><element name="TEI"><ref name="p"/></element></define>
        <define name="p"><element name="p">${pContent}</element></define>
        <define name="macro.text"><zeroOrMore><choice><text/><ref name="hi"/></choice></zeroOrMore></define>
        <define name="hi"><element name="hi"><ref name="macro.text"/></element></define>
        <define name="pb"><element name="pb"><empty/></element></define>
        <define name="lg"><element name="lg"><ref name="hi"/></element></define>
      </grammar>`,
      'application/xml',
    );

  const makeManager = (schemaXML: XMLDocument) => {
    const manager = Object.create(SchemaManager.prototype) as SchemaManager;
    manager.schemaXML = schemaXML;
    manager.getRoot = () => 'TEI';
    return manager;
  };

  it('matches the uncached schema walk for each tag', () => {
    const manager = makeManager(rng('<ref name="macro.text"/>'));
    const tags = ['TEI', 'p', 'hi', 'pb', 'lg', 'unknown'];
    const uncached = tags.map((tag) =>
      tag === 'TEI'
        ? false
        : (
            manager as unknown as { computeCanTagContainText: (t: string) => boolean }
          ).computeCanTagContainText(tag),
    );

    expect(tags.map((tag) => manager.canTagContainText(tag))).toEqual(uncached);
    expect(uncached).toEqual([false, true, true, false, false, false]);
    // second call is served from the cache and must agree
    expect(tags.map((tag) => manager.canTagContainText(tag))).toEqual(uncached);
  });

  it('drops cached answers when a different schema is loaded', () => {
    const manager = makeManager(rng('<ref name="macro.text"/>'));
    expect(manager.canTagContainText('p')).toBe(true);

    manager.schemaXML = rng('<empty/>');
    expect(manager.canTagContainText('p')).toBe(false);
  });
});
