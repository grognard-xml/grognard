import { relocateFindHit } from './relocateFindHit';
import { resolveTextHitInXml } from './resolveTextHitInXml';
import { contentSignature } from './resultsFreshness';
import { searchInContent } from './textSearchUtils';

// Shape of the C1163_1010.xml case in #63: a project search reads the file from disk, but opening
// it makes the schema href absolute, so every offset after the prolog shifts.
const body =
  '<TEI><teiHeader><title>郭璞</title></teiHeader><text><body><div>' +
  '<entry><form>循大</form><def>似均反說文循行也尒疋循自也\n<lb n="1010b04"/>' +
  '<persName key="person-1">郭璞</persName>曰自猶從也</def></entry></div></body></text></TEI>';
const disk = `<?xml-model href="schema/tei_all.rng"?>${body}`;
const prepared = `<?xml-model href="/Users/someone/project/schema/tei_all.rng"?>${body}`;

const jumpFor = (content: string, matchIndexInFile: number) => {
  const hit = searchInContent(content, '郭璞', false).filter(
    // the header hit is dropped in Visual mode, as the search does
    (h) => h.start > content.indexOf('</teiHeader>'),
  )[matchIndexInFile];
  return {
    start: hit.start,
    end: hit.end,
    matchIndexInFile,
    query: '郭璞',
    ignoreCase: false,
    useRegex: false,
    searchedSignature: contentSignature(content),
  };
};

describe('relocateFindHit (#63)', () => {
  test('keeps the offsets when the text is the one searched', () => {
    const jump = jumpFor(disk, 0);
    expect(relocateFindHit(disk, jump, true)).toEqual({ start: jump.start, end: jump.end });
  });

  test('disk offsets used on the prepared text miss the hit', () => {
    const jump = jumpFor(disk, 0);
    expect(prepared.slice(jump.start, jump.end)).not.toBe('郭璞');
    expect(resolveTextHitInXml(prepared, jump.start, jump.end)?.teiXPath).not.toBe(
      '/TEI[1]/text[1]/body[1]/div[1]/entry[1]/def[1]/persName[1]',
    );
  });

  test('finds the same match again in the prepared text', () => {
    const located = relocateFindHit(prepared, jumpFor(disk, 0), true);
    expect(located).not.toBeNull();
    expect(prepared.slice(located!.start, located!.end)).toBe('郭璞');
    expect(resolveTextHitInXml(prepared, located!.start, located!.end)).toEqual({
      teiXPath: '/TEI[1]/text[1]/body[1]/div[1]/entry[1]/def[1]/persName[1]',
      startInElementText: 0,
      endInElementText: 2,
    });
  });

  test('gives up when the match no longer exists', () => {
    expect(
      relocateFindHit(
        prepared.replace('>郭璞</persName>', '>X</persName>'),
        jumpFor(disk, 0),
        true,
      ),
    ).toBeNull();
  });
});
