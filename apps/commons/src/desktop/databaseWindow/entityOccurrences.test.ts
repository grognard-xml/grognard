import { buildSnippet, extractKeyValues, findEntityOccurrences } from './entityOccurrences';

describe('findEntityOccurrences', () => {
  it('returns each exact key and ignores a different key and a longer prefix', () => {
    const xml = [
      '<!-- <persName key="person-51">注</persName> -->',
      '<p>晉書曰<persName key="person-51">郭璞</persName>字景純。</p>',
      '<persName key="person-5">某人</persName>',
      '<placeName key="person-510">别处</placeName>',
      '<persName key="person-51">又見</persName>',
    ].join('');

    const hits = findEntityOccurrences(xml, 'person-51');

    expect(hits).toHaveLength(2);
    expect(hits.map((hit) => hit.element)).toEqual(['persName', 'persName']);
    expect(xml.slice(hits[0].start, hits[0].end)).toBe('郭璞');
    expect(hits[0].snippet).toContain('晉書曰');
    expect(hits[0].snippet).toContain('郭璞');
    expect(hits[0].snippet).toContain('字景純');
    expect(hits[0].query).toBe('key="person-51"');
    // The comment holds the first copy of that text. The jump counts copies of
    // the text, so the real passages are the second and third copies.
    expect(hits[0].matchIndexInFile).toBe(1);
    expect(xml.slice(hits[1].start, hits[1].end)).toBe('又見');
    expect(hits[1].query).toBe('key="person-51"');
    expect(hits[1].matchIndexInFile).toBe(2);
  });

  it('reads a single-quoted key', () => {
    const xml = `<p>見<placeName key='person-51'>建康</placeName>。</p>`;
    const hits = findEntityOccurrences(xml, 'person-51');

    expect(hits).toHaveLength(1);
    expect(hits[0].element).toBe('placeName');
    expect(hits[0].query).toBe("key='person-51'");
    expect(hits[0].matchIndexInFile).toBe(0);
    expect(xml.slice(hits[0].start, hits[0].end)).toBe('建康');
  });

  it('uses the tag name as the snippet of an empty element', () => {
    const xml = `<p><persName key="person-51"/></p>`;
    const hits = findEntityOccurrences(xml, 'person-51');

    expect(hits).toHaveLength(1);
    expect(hits[0].element).toBe('persName');
    expect(hits[0].snippet).toBe('persName');
    expect(xml.slice(hits[0].start, hits[0].end)).toBe('<persName key="person-51"/>');
  });

  it('cuts a long passage to about 60 characters', () => {
    const xml = `<p>${'前'.repeat(80)}<persName key="person-51">郭璞</persName>${'後'.repeat(80)}</p>`;
    const hits = findEntityOccurrences(xml, 'person-51');

    expect(hits).toHaveLength(1);
    expect(hits[0].snippet.length).toBeLessThanOrEqual(60);
    expect(hits[0].snippet).toContain('郭璞');
  });

  it('adds no spaces in Chinese, Japanese, or Tibetan, and drops line wraps between their characters', () => {
    const zh = findEntityOccurrences(
      '<p>晉書曰郭\n璞<persName key="k1">郭\n  璞</persName>字\n景純。</p>',
      'k1',
    );
    expect(zh[0].snippet).toBe('晉書曰郭璞郭璞字景純。');
    const ja = findEntityOccurrences(
      '<p>吾輩は<persName key="k1">夏目漱石</persName>の猫である。</p>',
      'k1',
    );
    expect(ja[0].snippet).toBe('吾輩は夏目漱石の猫である。');
    const bo = findEntityOccurrences(
      '<p>དེ་ནས་<persName key="k1">ཙོང་ཁ་པ</persName>་ཆེན་པོ།</p>',
      'k1',
    );
    expect(bo[0].snippet).toBe('དེ་ནས་ཙོང་ཁ་པ་ཆེན་པོ།');
  });

  it('keeps spaces that are in Latin-script text', () => {
    const hits = findEntityOccurrences(
      '<p>said <persName key="k1">Guo Pu</persName>,\nthe poet</p>',
      'k1',
    );
    expect(hits[0].snippet).toBe('said Guo Pu, the poet');
  });

  it('never cuts a rare Han character or a Tibetan stack in half', () => {
    const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    const ext = buildSnippet('𠀀'.repeat(40), '𠀁'.repeat(70), '');
    expect(lone.test(ext)).toBe(false);
    expect(Array.from(ext)).toHaveLength(60);

    const stack = 'བསྒྲུབས';
    const bo = buildSnippet(stack.repeat(20), 'རྒྱལ་བ', stack.repeat(20));
    const body = bo.replace(/^…/, '').replace(/…$/, '');
    expect(/^[ཱ-྄ྍ-ྼ]/u.test(body)).toBe(false);
    expect(body).toContain('རྒྱལ་བ');
  });

  it('reports the inherited xml:lang of a passage', () => {
    const xml =
      '<text xml:lang="ja"><p><persName key="k1">漱石</persName></p>' +
      '<p xml:lang="bo"><persName key="k1">ཙོང་ཁ་པ</persName></p>' +
      '<p><persName key="k1" xml:lang="zh">郭璞</persName></p></text><p><persName key="k1">x</persName></p>';
    expect(findEntityOccurrences(xml, 'k1').map((hit) => hit.lang)).toEqual([
      'ja',
      'bo',
      'zh',
      null,
    ]);
  });

  it('matches element names outside ASCII', () => {
    const hits = findEntityOccurrences('<人名 key="k1">郭璞</人名>', 'k1');
    expect(hits).toHaveLength(1);
    expect(hits[0].element).toBe('人名');
  });

  it('counts lines and matches correctly across many hits', () => {
    const lines = Array.from(
      { length: 50 },
      (_, n) => `<p>${n}<persName key="k1">名${n}</persName></p>`,
    );
    const xml = lines.join('\n');
    const hits = findEntityOccurrences(xml, 'k1');
    expect(hits).toHaveLength(50);
    hits.forEach((hit, n) => {
      expect(hit.line).toBe(n + 1);
      expect(hit.matchIndexInFile).toBe(n);
      expect(xml.slice(hit.start, hit.end)).toBe(`名${n}`);
    });
  });

  it('collects key values for the file index', () => {
    expect([...extractKeyValues(`<a key="p-1"/><b key='p-2'>x</b><c ref="p-3"/>`)]).toEqual([
      'p-1',
      'p-2',
    ]);
  });
});
