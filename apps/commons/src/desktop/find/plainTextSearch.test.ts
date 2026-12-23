import { replaceAllInContent } from './replaceText';
import { resolveTextRangeInXml } from './resolveTextHitInXml';
import { highlightTextHitInEditor, clearActiveFindHighlightInEditor } from './selectTextInEditor';
import { searchPlainText } from './textSearchUtils';
import { filterHitsForWysiwygEditor } from './wysiwygVisibleHits';

jest.mock('../xpath/teiXPathWalker', () => ({
  findEditorNodeByTeiXPath: (body: Element, xpath: string) => {
    let node: Element | undefined = body;
    for (const step of xpath.split('/').filter(Boolean)) {
      const [, name, index] = /^([\w:]+)\[(\d+)\]$/.exec(step)!;
      node = Array.from(node!.children).filter((el) => el.getAttribute('_tag') === name)[
        Number(index) - 1
      ];
    }
    return node ?? null;
  },
}));

const doc = (body: string) => `<TEI><text><body>${body}</body></text></TEI>`;
const find = (xml: string, query: string, useRegex = false) =>
  filterHitsForWysiwygEditor(xml, searchPlainText(xml, query, useRegex));
const slices = (xml: string, query: string) =>
  find(xml, query).map((hit) => xml.slice(hit.start, hit.end));

const LEMMA = '<p>祈<seg type="lemma" xml:id="lem-1">䎶</seg>用魚</p>';

describe('searchPlainText', () => {
  it('finds text that crosses tags', () => {
    const xml = doc(LEMMA);
    expect(slices(xml, '祈䎶用魚')).toEqual(['祈<seg type="lemma" xml:id="lem-1">䎶</seg>用魚']);
    expect(find(xml, '祈䎶用魚')[0]!.snippet.match).toBe('祈䎶用魚');
    expect(find(xml, '祈䎶用魚')[0]!.replaceable).toBe(false);
    expect(find(xml, '用魚')[0]!.replaceable).toBe(true);
  });

  it('skips over a note in the text around it, and searches the note on its own', () => {
    const xml = doc('<p>祈䎶<note>音<hi>耳</hi>也</note>用魚</p>');
    expect(find(xml, '祈䎶用魚')).toHaveLength(1);
    expect(find(xml, '音耳也')).toHaveLength(1);
    expect(find(xml, '䎶音')).toHaveLength(0);
  });

  it('does not match across paragraphs or the header', () => {
    const xml = `<TEI><teiHeader><title>祈用</title></teiHeader><text><body><p>祈</p><p>用</p></body></text></TEI>`;
    expect(find(xml, '祈用')).toHaveLength(0);
  });

  it('ignores line breaks between Chinese characters but keeps them as spaces in English', () => {
    expect(find(doc('<p>祈\n    <seg>䎶</seg>\n    用</p>'), '祈䎶用')).toHaveLength(1);
    expect(find(doc('<p><hi>fish</hi>\n  <hi>sacrifice</hi></p>'), 'fish sacrifice')).toHaveLength(
      1,
    );
  });

  it('maps entities, rare characters, glyphs and regular expressions', () => {
    expect(slices(doc('<p>A&amp;<hi>B</hi></p>'), 'A&B')).toEqual(['A&amp;<hi>B']);
    expect(slices(doc('<p>𦍌<seg>羊</seg></p>'), '𦍌羊')).toEqual(['𦍌<seg>羊']);
    expect(find(doc('<p>甲<g ref="#x"/>乙</p>'), '甲乙')).toHaveLength(0);
    expect(find(doc(LEMMA), '祈.用', true)).toHaveLength(1);
  });

  it('keeps Replace All away from matches that cross tags', () => {
    const xml = doc(`${LEMMA}<p>祈䎶</p>`);
    const result = replaceAllInContent(xml, '祈䎶', '禱', false);
    expect(result).toMatchObject({ count: 1, skippedNonReplaceable: 1 });
    expect(result.content).toBe(doc(`${LEMMA}<p>禱</p>`));
  });
});

describe('highlighting a match that crosses tags', () => {
  it('covers every part, leaves the note out, and cleans up', () => {
    const xml = doc('<p>祈<seg>䎶</seg><note>音耳</note>用魚也</p>');
    document.body.innerHTML =
      '<div _tag="TEI"><div _tag="text"><div _tag="body"><p _tag="p">' +
      // The editor can hold a zero-width placeholder that the XML does not.
      '\uFEFF祈<span _tag="seg">䎶</span><span _tag="note">音耳</span>用魚也' +
      '</p></div></div></div>';
    const body = document.body;
    const before = body.innerHTML;
    (window as unknown as { writer: unknown }).writer = { editor: { getBody: () => body } };

    const [hit] = find(xml, '祈䎶用魚');
    const range = resolveTextRangeInXml(xml, hit!.start, hit!.end)!;
    expect(highlightTextHitInEditor(range.from, range.to)).toBe(true);
    const marked = Array.from(body.querySelectorAll('.lw-find-hit-active'), (el) => el.textContent);
    expect(marked).toEqual(['祈', '䎶', '用魚']);

    clearActiveFindHighlightInEditor();
    expect(body.innerHTML.replace(/ class="[^"]*"/g, '')).toBe(before);
  });
});
