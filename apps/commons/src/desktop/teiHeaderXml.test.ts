import {
  applyHeaderPathUpdates,
  inspectHeaderLooseText,
  mergeEditorBodyWithStoredHeader,
  mergeStoredHeaderForValidation,
  readHeaderPathValues,
  stripTeiHeaderForVisualEditor,
  tidyTeiHeader,
} from './teiHeaderXml';
import { stampContentBeforeSave } from './revisionDescXml';

const skeleton = `<?xml version="1.0" encoding="UTF-8"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
<teiHeader>
  <fileDesc>
    <titleStmt><title>Untitled</title></titleStmt>
    <publicationStmt><publisher/></publicationStmt>
    <sourceDesc><p/></sourceDesc>
  </fileDesc>
</teiHeader>
<text>
  <body>
    <p>Body text</p>
  </body>
</text>
</TEI>`;

const withEncodingDesc = skeleton.replace(
  '</fileDesc>',
  `</fileDesc>
  <encodingDesc>
    <projectDesc><p>Project</p></projectDesc>
    <editorialDecl><p>Policy</p></editorialDecl>
    <classDecl>
      <taxonomy xml:id="genres">
        <category xml:id="history"><catDesc>History</catDesc>
          <category xml:id="annals"><catDesc>Annals</catDesc></category>
        </category>
      </taxonomy>
    </classDecl>
    <charDecl><char xml:id="g1"/></charDecl>
  </encodingDesc>
  <profileDesc><langUsage><language ident="lzh"/></langUsage></profileDesc>`,
);

const encodingDescOf = (xml: string) =>
  new XMLSerializer().serializeToString(
    new DOMParser()
      .parseFromString(xml, 'application/xml')
      .getElementsByTagName('encodingDesc')[0]!,
  );

describe('stripTeiHeaderForVisualEditor', () => {
  test('removes teiHeader but keeps text body', () => {
    const stripped = stripTeiHeaderForVisualEditor(skeleton);
    expect(stripped).not.toContain('<teiHeader');
    expect(stripped).toContain('<text');
    expect(stripped).toContain('Body text');
  });
});

describe('mergeEditorBodyWithStoredHeader', () => {
  test('replaces text from editor while preserving stored header', () => {
    const editorOnly = stripTeiHeaderForVisualEditor(skeleton).replace('Body text', 'Edited body');
    const merged = mergeEditorBodyWithStoredHeader(editorOnly, skeleton);
    expect(merged).toContain('<teiHeader');
    expect(merged).toContain('<title>Untitled</title>');
    expect(merged).toContain('Edited body');
    expect(merged).not.toContain('Body text');
  });
});

describe('mergeStoredHeaderForValidation', () => {
  test('reattaches header from stored file for validation', () => {
    const editorOnly = stripTeiHeaderForVisualEditor(skeleton);
    const merged = mergeStoredHeaderForValidation(editorOnly, skeleton);
    expect(merged).toContain('<teiHeader');
    expect(merged).toContain('Body text');
  });

  test('returns editor xml when stored has no header', () => {
    const editorOnly = stripTeiHeaderForVisualEditor(skeleton);
    expect(mergeStoredHeaderForValidation(editorOnly, editorOnly)).toBe(editorOnly);
  });

  test('keeps malformed source xml so validation reports the source parse error', () => {
    const malformed = skeleton.replace('<p>Body text</p>', '<p>Body text');
    expect(mergeStoredHeaderForValidation(malformed, skeleton)).toBe(malformed);
  });

  test('keeps encodingDesc, so the Source buffer matches the file', () => {
    const merged = mergeStoredHeaderForValidation(
      stripTeiHeaderForVisualEditor(withEncodingDesc),
      withEncodingDesc,
    );
    expect(encodingDescOf(merged)).toBe(encodingDescOf(withEncodingDesc));
  });

  test('leaves publicationStmt and language as they are in the file', () => {
    const header = `<publicationStmt><publisher>P</publisher><date>2026</date><distributor>D</distributor><p>Note</p></publicationStmt>`;
    const stored = skeleton
      .replace('<publicationStmt><publisher/></publicationStmt>', header)
      .replace(
        '</fileDesc>',
        '</fileDesc><profileDesc><langUsage><language>Classical Chinese</language></langUsage></profileDesc>',
      );
    const merged = mergeStoredHeaderForValidation(stripTeiHeaderForVisualEditor(stored), stored);
    expect(merged).toContain(header);
    expect(merged).toContain('<language>Classical Chinese</language>');
  });
});

describe('Visual and Source round trip', () => {
  test('keeps every header element through a mode switch, back again, and a save', async () => {
    // Visual → Source: the merged document becomes the Source buffer.
    const sourceBuffer = mergeStoredHeaderForValidation(
      stripTeiHeaderForVisualEditor(withEncodingDesc),
      withEncodingDesc,
    ).replace('Body text', 'Edited in source');

    // Source → Visual: the buffer becomes the stored snapshot, the body is reloaded.
    const visual = stripTeiHeaderForVisualEditor(sourceBuffer);

    // Save from Visual mode, including the save stamp.
    const saved = await stampContentBeforeSave(
      mergeEditorBodyWithStoredHeader(visual, sourceBuffer),
      'teiAll',
    );

    const doc = new DOMParser().parseFromString(saved, 'application/xml');
    const ids = (tag: string) =>
      Array.from(doc.getElementsByTagName(tag)).map((el) => el.getAttribute('xml:id'));
    expect(ids('classDecl')).toHaveLength(1);
    expect(ids('taxonomy')).toEqual(['genres']);
    expect(ids('category')).toEqual(['history', 'annals']);
    expect(saved).toContain('<catDesc>Annals</catDesc>');
    expect(saved).toContain('<projectDesc><p>Project</p></projectDesc>');
    expect(saved).toContain('<editorialDecl><p>Policy</p></editorialDecl>');
    expect(saved).toContain('<charDecl>');
    expect(saved).toContain('<appInfo>');
    expect(saved).toContain('<title>Untitled</title>');
    expect(saved).toContain('<language ident="lzh"/>');
    expect(saved).toContain('Edited in source');
  });
});

describe('language metadata path', () => {
  test('stores language as ident attribute without text content', () => {
    const updated = applyHeaderPathUpdates(skeleton, [
      { path: 'profileDesc/langUsage/language', value: 'English' },
    ]);
    expect(updated).toContain('ident="eng"');
    expect(updated).not.toMatch(/<language[^>]*>English<\/language>/);

    const values = readHeaderPathValues(updated, ['profileDesc/langUsage/language']);
    expect(values['profileDesc/langUsage/language']).toBe('eng');
  });
});

describe('inspectHeaderLooseText', () => {
  test('detects loose text in publicationStmt', () => {
    const bad = skeleton.replace(
      '<publicationStmt><publisher/></publicationStmt>',
      '<publicationStmt>oops</publicationStmt>',
    );
    expect(inspectHeaderLooseText(bad)).toMatchObject({
      hasHeader: true,
      publicationStmt: true,
      sourceDesc: false,
    });
  });
});

describe('sourceDesc paragraph normalization', () => {
  test('keeps an empty paragraph when sourceDesc/p is cleared', () => {
    const updated = applyHeaderPathUpdates(skeleton, [
      { path: 'titleStmt/title', value: 'Chapter One' },
      { path: 'sourceDesc/p', value: '' },
    ]);
    expect(updated).toContain('<title>Chapter One</title>');
    expect(updated).toMatch(/<sourceDesc>\s*<p\s*\/?>\s*<\/sourceDesc>/);
    expect(inspectHeaderLooseText(updated).sourceDesc).toBe(false);
  });
});

describe('publicationStmt normalization', () => {
  test('removes the placeholder paragraph and places new elements in the usual order', () => {
    const updated = applyHeaderPathUpdates(skeleton, [
      { path: 'publicationStmt/availability/licence', value: 'CC BY' },
      { path: 'publicationStmt/distributor', value: 'CNRS' },
    ]);

    expect(updated).toContain(
      '<publicationStmt><publisher/><distributor>CNRS</distributor><availability><licence>CC BY</licence></availability></publicationStmt>',
    );
    expect(updated).not.toContain('<publicationStmt><p/>');
  });

  test('adds agency placeholder when only licence metadata is provided', () => {
    const updated = applyHeaderPathUpdates(skeleton, [
      { path: 'publicationStmt/availability/licence', value: 'CC BY' },
    ]);

    expect(updated).toContain('<publisher/>');
    expect(updated).toContain('<availability><licence>CC BY</licence></availability>');
    expect(updated).not.toContain('<publicationStmt><p/>');
  });
});

describe('metadata edits lose nothing', () => {
  const rich = skeleton.replace(
    '<publicationStmt><publisher/></publicationStmt>',
    '<publicationStmt><publisher>P</publisher><availability><licence target="x">CC <ref target="y">BY</ref></licence></availability><p>Note</p></publicationStmt>',
  );

  test('writing back an unchanged field leaves its markup alone', () => {
    const path = 'publicationStmt/availability/licence';
    const value = readHeaderPathValues(rich, [path])[path]!;
    expect(applyHeaderPathUpdates(rich, [{ path, value }])).toBe(rich);
  });

  test('a publicationStmt edit keeps a paragraph that has content', () => {
    const updated = applyHeaderPathUpdates(rich, [
      { path: 'publicationStmt/distributor', value: 'D' },
    ]);
    expect(updated).toContain('<publisher>P</publisher><distributor>D</distributor>');
    expect(updated).toContain('<p>Note</p>');
  });
});

describe('tidyTeiHeader', () => {
  test('adds and reorders without removing anything', () => {
    const messy = skeleton
      .replace(
        '<publicationStmt><publisher/></publicationStmt>',
        '<publicationStmt><p/><date>2026</date><publisher>P</publisher><p>Note</p></publicationStmt>',
      )
      .replace('<sourceDesc><p/></sourceDesc>', '<sourceDesc>Born digital</sourceDesc>')
      .replace(
        '</fileDesc>',
        '</fileDesc><profileDesc><langUsage><language>English</language><language>Classical Chinese</language></langUsage></profileDesc>',
      );
    const tidied = tidyTeiHeader(messy);
    expect(tidied).toContain(
      '<publicationStmt><publisher>P</publisher><date>2026</date><p>Note</p></publicationStmt>',
    );
    expect(tidied).toContain('<sourceDesc><p>Born digital</p></sourceDesc>');
    expect(tidied).toContain('<language ident="eng">English</language>');
    expect(tidied).toContain('<language>Classical Chinese</language>');
  });

  test('keeps a paragraph that holds only a comment', () => {
    const commented = skeleton.replace(
      '<publicationStmt><publisher/></publicationStmt>',
      '<publicationStmt><publisher>P</publisher><p><!-- check licence --></p></publicationStmt>',
    );
    expect(tidyTeiHeader(commented)).toBe(commented);
  });

  test('returns a tidy file unchanged', () => {
    expect(tidyTeiHeader(skeleton)).toBe(skeleton);
  });
});
