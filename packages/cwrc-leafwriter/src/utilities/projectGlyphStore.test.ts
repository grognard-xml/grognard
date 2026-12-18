import type Writer from '../js/Writer';
import type { ComposerSlot } from './composerTree';
import type { GlyphwikiCandidate } from './glyphwikiIndex';
import {
  addProjectGlyph,
  emptyProjectGlyphRegistry,
  parseProjectGlyphRegistry,
  type ProjectGlyph,
} from './projectGlyphRegistry';
import {
  adoptGlyphwikiCandidateAndInsert,
  composeAndInsertProjectGlyph,
  composeTreeAndInsertProjectGlyph,
  isComponentInputReady,
  isSlotReady,
  previewComposerTree,
  previewComposition,
  resolveComponentInput,
} from './projectGlyphStore';

jest.mock('./glyphwikiIndex', () => ({
  findGlyphwikiCandidates: jest.fn((a: string, b: string) => {
    if ([a, b].sort().join(',') === 'u67d0,u8a00') {
      return [
        {
          name: 'someuser_g001',
          kageData: '99:0:0:0:0:200:100:u8a00:0:0:0$99:0:0:0:100:200:200:u67d0:0:0:0',
          componentA: 'u8a00',
          componentB: 'u67d0',
        },
      ];
    }
    return [];
  }),
}));

const composedGlyph: ProjectGlyph = {
  id: 'chhiv-0001',
  ids: '⿱一二',
  kage: '99:0:0:0:0:200:100:u4e00:0:0:0$99:0:0:0:100:200:200:u4e8c:0:0:0',
  svgRelativeUrl: '_glyphs/chhiv-0001.svg',
  sourceType: 'composed',
  createdAt: '2026-09-24T00:00:00.000Z',
};

describe('resolveComponentInput', () => {
  const registry = addProjectGlyph(emptyProjectGlyphRegistry(), composedGlyph);

  it('converts a single typed/pasted Unicode character to its bundled name', () => {
    expect(resolveComponentInput('言', registry)).toEqual({ name: 'u8a00', kind: 'unicode' });
  });

  it('zero-pads a low-codepoint character to match GlyphWiki\'s naming (e.g. "5" -> "u0035", not "u35")', () => {
    expect(resolveComponentInput('5', registry)).toEqual({ name: 'u0035', kind: 'unicode' });
  });

  it('treats a known project glyph id as-is', () => {
    expect(resolveComponentInput('chhiv-0001', registry)).toEqual({
      name: 'chhiv-0001',
      kind: 'project-glyph',
    });
  });

  it('reports an unrecognized multi-character string as unknown', () => {
    expect(resolveComponentInput('chhiv-9999', registry)).toEqual({
      name: 'chhiv-9999',
      kind: 'unknown',
    });
  });
});

describe('previewComposition', () => {
  it('renders a live preview for two ordinary bundled characters with no unresolved components', () => {
    const preview = previewComposition('⿰', '言', '某', emptyProjectGlyphRegistry());
    expect(preview.unresolvedComponents).toEqual([]);
    expect(preview.svg).toContain('<svg');
    expect(preview.ids).toBe('⿰言某');
  });

  it('flags an existing Unicode character for a composition with a standard decomposition on record (real bundled IDS index, not mocked)', () => {
    const preview = previewComposition('⿰', '言', '某', emptyProjectGlyphRegistry());
    expect(preview.existingUnicodeChar).toBe('謀');
  });

  it('reports no existing Unicode character for a composition with no standard decomposition on record', () => {
    const preview = previewComposition('⿰', '牙', '齒', emptyProjectGlyphRegistry());
    expect(preview.existingUnicodeChar).toBeNull();
  });

  it('can compose using an already-composed project glyph as a component', () => {
    const registry = addProjectGlyph(emptyProjectGlyphRegistry(), composedGlyph);
    const preview = previewComposition('⿰', '言', 'chhiv-0001', registry);
    expect(preview.unresolvedComponents).toEqual([]);
    expect(preview.ids).toBe('⿰言chhiv-0001');
  });

  it('reports an unresolved component rather than silently dropping it', () => {
    const preview = previewComposition('⿰', '言', 'nope', emptyProjectGlyphRegistry());
    expect(preview.unresolvedComponents).toEqual(['nope']);
  });

  it('surfaces GlyphWiki candidates for the pair, independent of the chosen operator', () => {
    const preview = previewComposition('⿱', '言', '某', emptyProjectGlyphRegistry());
    expect(preview.glyphwikiCandidates).toHaveLength(1);
    expect(preview.glyphwikiCandidates[0].name).toBe('someuser_g001');
  });

  it('reports no candidates for a pair GlyphWiki has no compound of', () => {
    const preview = previewComposition('⿰', '一', '二', emptyProjectGlyphRegistry());
    expect(preview.glyphwikiCandidates).toEqual([]);
  });
});

describe('composeAndInsertProjectGlyph', () => {
  const makeFakeWriter = (): { writer: Writer; addStructureTag: jest.Mock } => {
    const addStructureTag = jest.fn(({ tagName }: { tagName: string }) => ({
      id: `${tagName}-1`,
      isConnected: true,
    }));
    const editor = {
      selection: {
        getBookmark: () => ({ id: 'bookmark' }),
        setRng: () => {},
        setContent: () => {},
      },
      dom: { createRng: () => ({ setStartAfter: () => {}, collapse: () => {} }) },
      getBody: () => ({}),
      focus: () => {},
    };
    const writer = {
      editor,
      tagger: {
        ADD: 'ADD',
        addStructureTag,
        processNewContent: () => {},
      },
      schemaManager: { getCurrentSchema: () => ({ mapping: 'teiAll' }) },
      event: () => ({ publish: jest.fn() }),
      overmindState: { document: { xml: '<TEI/>' } },
      overmindActions: { document: { updateXMLHeader: () => {}, setDocumentXml: () => {} } },
    } as unknown as Writer;
    return { writer, addStructureTag };
  };

  const installFakeProjectApi = (files: Map<string, string>) => {
    window.__leafWriterProject = {
      getProjectRootPath: () => '/project',
    } as unknown as typeof window.__leafWriterProject;
    window.electronAPI = {
      pathExists: async (path: string) => files.has(path),
      readFile: async (path: string) => files.get(path) ?? '',
      writeFile: async (path: string, content: string) => {
        files.set(path, content);
      },
      ensureDirectory: async () => {},
    } as unknown as typeof window.electronAPI;
  };

  afterEach(() => {
    window.__leafWriterProject = undefined;
    window.electronAPI = undefined;
  });

  it('composes, persists the registry and SVG, and inserts a <g ref> into the document', async () => {
    const files = new Map<string, string>();
    installFakeProjectApi(files);
    const { writer, addStructureTag } = makeFakeWriter();
    window.__desktopStoredDocumentXml = `<?xml version="1.0"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader><fileDesc><titleStmt><title>T</title></titleStmt><publicationStmt><p>U</p></publicationStmt><sourceDesc><p>N</p></sourceDesc></fileDesc></teiHeader>
  <text><body><p>Hi</p></body></text>
</TEI>`;

    const result = await composeAndInsertProjectGlyph(writer, '⿰', '言', '某');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.glyph.id).toBe('chhiv-0001');
    expect(result.glyph.ids).toBe('⿰言某');
    expect(files.get('/project/project-glyphs.json')).toContain('chhiv-0001');
    expect(files.get('/project/_glyphs/chhiv-0001.svg')).toContain('<svg');
    expect(addStructureTag).toHaveBeenCalledWith(
      expect.objectContaining({
        tagName: 'g',
        attributes: expect.objectContaining({ ref: '#chhiv-0001' }),
      }),
    );

    window.__desktopStoredDocumentXml = undefined;
  });

  it('refuses to save when a component is unresolved, without touching disk', async () => {
    const files = new Map<string, string>();
    installFakeProjectApi(files);
    const { writer } = makeFakeWriter();

    const result = await composeAndInsertProjectGlyph(writer, '⿰', '言', 'not-a-real-thing');
    expect(result.ok).toBe(false);
    expect(files.size).toBe(0);
  });
});

describe('adoptGlyphwikiCandidateAndInsert', () => {
  const candidate: GlyphwikiCandidate = {
    name: 'someuser_g001',
    kageData: '99:0:0:0:0:200:100:u8a00:0:0:0$99:0:0:0:100:200:200:u67d0:0:0:0',
    componentA: 'u8a00',
    componentB: 'u67d0',
  };

  const makeFakeWriter = (): { writer: Writer; addStructureTag: jest.Mock } => {
    const addStructureTag = jest.fn(({ tagName }: { tagName: string }) => ({
      id: `${tagName}-1`,
      isConnected: true,
    }));
    const editor = {
      selection: {
        getBookmark: () => ({ id: 'bookmark' }),
        setRng: () => {},
        setContent: () => {},
      },
      dom: { createRng: () => ({ setStartAfter: () => {}, collapse: () => {} }) },
      getBody: () => ({}),
      focus: () => {},
    };
    const writer = {
      editor,
      tagger: { ADD: 'ADD', addStructureTag, processNewContent: () => {} },
      schemaManager: { getCurrentSchema: () => ({ mapping: 'teiAll' }) },
      event: () => ({ publish: jest.fn() }),
      overmindState: { document: { xml: '<TEI/>' } },
      overmindActions: { document: { updateXMLHeader: () => {}, setDocumentXml: () => {} } },
    } as unknown as Writer;
    return { writer, addStructureTag };
  };

  const installFakeProjectApi = (files: Map<string, string>) => {
    window.__leafWriterProject = {
      getProjectRootPath: () => '/project',
    } as unknown as typeof window.__leafWriterProject;
    window.electronAPI = {
      pathExists: async (path: string) => files.has(path),
      readFile: async (path: string) => files.get(path) ?? '',
      writeFile: async (path: string, content: string) => {
        files.set(path, content);
      },
      ensureDirectory: async () => {},
    } as unknown as typeof window.electronAPI;
  };

  afterEach(() => {
    window.__leafWriterProject = undefined;
    window.electronAPI = undefined;
  });

  it('adopts a candidate as a project glyph, keeping its GlyphWiki id as provenance', async () => {
    const files = new Map<string, string>();
    installFakeProjectApi(files);
    const { writer, addStructureTag } = makeFakeWriter();
    window.__desktopStoredDocumentXml = `<?xml version="1.0"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader><fileDesc><titleStmt><title>T</title></titleStmt><publicationStmt><p>U</p></publicationStmt><sourceDesc><p>N</p></sourceDesc></fileDesc></teiHeader>
  <text><body><p>Hi</p></body></text>
</TEI>`;

    const result = await adoptGlyphwikiCandidateAndInsert(writer, candidate);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.glyph.sourceType).toBe('glyphwiki');
    expect(result.glyph.glyphwikiId).toBe('someuser_g001');
    expect(result.glyph.kage).toBe(candidate.kageData);
    expect(files.get('/project/project-glyphs.json')).toContain('someuser_g001');
    expect(addStructureTag).toHaveBeenCalledWith(
      expect.objectContaining({
        tagName: 'g',
        attributes: expect.objectContaining({ ref: '#chhiv-0001' }),
      }),
    );

    window.__desktopStoredDocumentXml = undefined;
  });

  it('refuses to adopt a candidate whose components are not actually resolvable', async () => {
    const files = new Map<string, string>();
    installFakeProjectApi(files);
    const { writer } = makeFakeWriter();

    const brokenCandidate: GlyphwikiCandidate = {
      name: 'someuser_g002',
      kageData: '99:0:0:0:0:200:100:not-a-real-component:0:0:0$99:0:0:0:100:200:200:u67d0:0:0:0',
      componentA: 'not-a-real-component',
      componentB: 'u67d0',
    };
    const result = await adoptGlyphwikiCandidateAndInsert(writer, brokenCandidate);
    expect(result.ok).toBe(false);
    expect(files.size).toBe(0);
  });
});

describe('previewComposerTree layout boxes', () => {
  it('skips Unicode Insert when boxes differ from the operator defaults', () => {
    const defaults = previewComposerTree(
      '⿰',
      [
        { kind: 'leaf', input: '木' },
        { kind: 'leaf', input: '木' },
      ],
      emptyProjectGlyphRegistry(),
    );
    expect(defaults.existingUnicodeChar).toBeTruthy();

    const adjusted = previewComposerTree(
      '⿰',
      [
        { kind: 'leaf', input: '木' },
        { kind: 'leaf', input: '木' },
      ],
      emptyProjectGlyphRegistry(),
      [
        { left: 0, top: 0, right: 50, bottom: 200 },
        { left: 50, top: 0, right: 200, bottom: 200 },
      ],
    );
    expect(adjusted.existingUnicodeChar).toBeNull();
    expect(adjusted.glyphwikiCandidates).toEqual([]);
    expect(adjusted.kageData).not.toBe(defaults.kageData);
  });
});

describe('previewComposerTree (Phase D nesting, Phase B three-part operators)', () => {
  it('renders a nested composition (a slot that is itself a two-part sub-composition)', () => {
    const nestedSlot: ComposerSlot = {
      kind: 'nested',
      operator: '⿱',
      parts: [
        { kind: 'leaf', input: '攴' },
        { kind: 'leaf', input: '女' },
      ],
    };
    const preview = previewComposerTree(
      '⿰',
      [{ kind: 'leaf', input: '言' }, nestedSlot],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.unresolvedComponents).toEqual([]);
    expect(preview.svg).toContain('<svg');
  });

  it('builds a proper nested IDS string - the nested operator embedded directly, not a synthetic name', () => {
    const nestedSlot: ComposerSlot = {
      kind: 'nested',
      operator: '⿱',
      parts: [
        { kind: 'leaf', input: '攴' },
        { kind: 'leaf', input: '女' },
      ],
    };
    const preview = previewComposerTree(
      '⿰',
      [{ kind: 'leaf', input: '言' }, nestedSlot],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.ids).toBe('⿰言⿱攴女');
  });

  it('reports an unresolved component from deep inside a nested slot', () => {
    const nestedSlot: ComposerSlot = {
      kind: 'nested',
      operator: '⿱',
      parts: [
        { kind: 'leaf', input: 'not-a-real-thing' },
        { kind: 'leaf', input: '女' },
      ],
    };
    const preview = previewComposerTree(
      '⿰',
      [{ kind: 'leaf', input: '言' }, nestedSlot],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.unresolvedComponents).toEqual(['not-a-real-thing']);
  });

  it('reports no GlyphWiki candidates when either slot is nested (no single component pair to search on)', () => {
    const nestedSlot: ComposerSlot = {
      kind: 'nested',
      operator: '⿱',
      parts: [
        { kind: 'leaf', input: '攴' },
        { kind: 'leaf', input: '女' },
      ],
    };
    const preview = previewComposerTree(
      '⿰',
      [{ kind: 'leaf', input: '言' }, nestedSlot],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.glyphwikiCandidates).toEqual([]);
  });

  it('supports nesting to arbitrary depth (three levels)', () => {
    const deepSlot: ComposerSlot = {
      kind: 'nested',
      operator: '⿰',
      parts: [
        { kind: 'leaf', input: '言' },
        {
          kind: 'nested',
          operator: '⿱',
          parts: [
            { kind: 'leaf', input: '攴' },
            {
              kind: 'nested',
              operator: '⿰',
              parts: [
                { kind: 'leaf', input: '一' },
                { kind: 'leaf', input: '二' },
              ],
            },
          ],
        },
      ],
    };
    const preview = previewComposerTree(
      '⿱',
      [deepSlot, { kind: 'leaf', input: '女' }],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.unresolvedComponents).toEqual([]);
    expect(preview.ids).toBe('⿱⿰言⿱攴⿰一二女');
  });

  it('renders a three-part composition (⿲/⿳)', () => {
    const preview = previewComposerTree(
      '⿲',
      [
        { kind: 'leaf', input: '一' },
        { kind: 'leaf', input: '二' },
        { kind: 'leaf', input: '三' },
      ],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.unresolvedComponents).toEqual([]);
    expect(preview.ids).toBe('⿲一二三');
    expect(preview.kageData.split('$')).toHaveLength(3);
  });

  it('reports no GlyphWiki candidates for a three-part composition (the index is pairs only)', () => {
    const preview = previewComposerTree(
      '⿲',
      [
        { kind: 'leaf', input: '一' },
        { kind: 'leaf', input: '二' },
        { kind: 'leaf', input: '三' },
      ],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.glyphwikiCandidates).toEqual([]);
  });
});

describe('composeTreeAndInsertProjectGlyph (Phase D nesting)', () => {
  const makeFakeWriter = (): { writer: Writer; addStructureTag: jest.Mock } => {
    const addStructureTag = jest.fn(({ tagName }: { tagName: string }) => ({
      id: `${tagName}-1`,
      isConnected: true,
    }));
    const editor = {
      selection: {
        getBookmark: () => ({ id: 'bookmark' }),
        setRng: () => {},
        setContent: () => {},
      },
      dom: { createRng: () => ({ setStartAfter: () => {}, collapse: () => {} }) },
      getBody: () => ({}),
      focus: () => {},
    };
    const writer = {
      editor,
      tagger: { ADD: 'ADD', addStructureTag, processNewContent: () => {} },
      schemaManager: { getCurrentSchema: () => ({ mapping: 'teiAll' }) },
      event: () => ({ publish: jest.fn() }),
      overmindState: { document: { xml: '<TEI/>' } },
      overmindActions: { document: { updateXMLHeader: () => {}, setDocumentXml: () => {} } },
    } as unknown as Writer;
    return { writer, addStructureTag };
  };

  const installFakeProjectApi = (files: Map<string, string>) => {
    window.__leafWriterProject = {
      getProjectRootPath: () => '/project',
    } as unknown as typeof window.__leafWriterProject;
    window.electronAPI = {
      pathExists: async (path: string) => files.has(path),
      readFile: async (path: string) => files.get(path) ?? '',
      writeFile: async (path: string, content: string) => {
        files.set(path, content);
      },
      ensureDirectory: async () => {},
    } as unknown as typeof window.electronAPI;
  };

  afterEach(() => {
    window.__leafWriterProject = undefined;
    window.electronAPI = undefined;
  });

  it('persists every nested sub-part as its own real project glyph, and inserts only the root', async () => {
    const files = new Map<string, string>();
    installFakeProjectApi(files);
    const { writer, addStructureTag } = makeFakeWriter();
    window.__desktopStoredDocumentXml = `<?xml version="1.0"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader><fileDesc><titleStmt><title>T</title></titleStmt><publicationStmt><p>U</p></publicationStmt><sourceDesc><p>N</p></sourceDesc></fileDesc></teiHeader>
  <text><body><p>Hi</p></body></text>
</TEI>`;

    const nestedSlot: ComposerSlot = {
      kind: 'nested',
      operator: '⿱',
      parts: [
        { kind: 'leaf', input: '攴' },
        { kind: 'leaf', input: '女' },
      ],
    };
    const result = await composeTreeAndInsertProjectGlyph(writer, '⿰', [
      { kind: 'leaf', input: '言' },
      nestedSlot,
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // The nested sub-part (⿱攴女) was allocated the first id and persisted
    // to the registry as its own reusable glyph, distinct from the root.
    const registry = parseProjectGlyphRegistry(files.get('/project/project-glyphs.json') ?? '');
    expect(registry.glyphs).toHaveLength(2);
    const nested = registry.glyphs.find((g) => g.ids === '⿱攴女');
    expect(nested).toBeDefined();
    expect(nested?.id).toBe('chhiv-0001');

    // The root references the nested part's freshly-minted id as its second component.
    expect(result.glyph.id).toBe('chhiv-0002');
    // 言 on the left of a pair is drawn as its left-hand form 訁 (u8a01), but
    // the saved IDS keeps what was typed.
    expect(result.glyph.componentIds).toEqual(['u8a01', 'chhiv-0001']);
    expect(result.glyph.ids).toBe('⿰言chhiv-0001');

    // Only the root was inserted into the document.
    expect(addStructureTag).toHaveBeenCalledTimes(1);
    expect(addStructureTag).toHaveBeenCalledWith(
      expect.objectContaining({
        tagName: 'g',
        attributes: expect.objectContaining({ ref: '#chhiv-0002' }),
      }),
    );

    window.__desktopStoredDocumentXml = undefined;
  });

  it('fails the whole save, without writing the registry, when a leaf deep inside a nested slot cannot be resolved', async () => {
    const files = new Map<string, string>();
    installFakeProjectApi(files);
    const { writer } = makeFakeWriter();

    const brokenNestedSlot: ComposerSlot = {
      kind: 'nested',
      operator: '⿱',
      parts: [
        { kind: 'leaf', input: 'not-a-real-thing' },
        { kind: 'leaf', input: '女' },
      ],
    };
    const result = await composeTreeAndInsertProjectGlyph(writer, '⿰', [
      { kind: 'leaf', input: '言' },
      brokenNestedSlot,
    ]);
    expect(result.ok).toBe(false);
    expect(files.has('/project/project-glyphs.json')).toBe(false);
  });

  it('composes and persists a three-part (⿲) composition, with all three component ids recorded', async () => {
    const files = new Map<string, string>();
    installFakeProjectApi(files);
    const { writer, addStructureTag } = makeFakeWriter();
    window.__desktopStoredDocumentXml = `<?xml version="1.0"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader><fileDesc><titleStmt><title>T</title></titleStmt><publicationStmt><p>U</p></publicationStmt><sourceDesc><p>N</p></sourceDesc></fileDesc></teiHeader>
  <text><body><p>Hi</p></body></text>
</TEI>`;

    const result = await composeTreeAndInsertProjectGlyph(writer, '⿲', [
      { kind: 'leaf', input: '一' },
      { kind: 'leaf', input: '二' },
      { kind: 'leaf', input: '三' },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.glyph.ids).toBe('⿲一二三');
    expect(result.glyph.componentIds).toEqual(['u4e00', 'u4e8c', 'u4e09']);
    expect(addStructureTag).toHaveBeenCalledWith(
      expect.objectContaining({
        tagName: 'g',
        attributes: expect.objectContaining({ ref: '#chhiv-0001' }),
      }),
    );

    window.__desktopStoredDocumentXml = undefined;
  });
});

describe('isComponentInputReady', () => {
  const registry = addProjectGlyph(emptyProjectGlyphRegistry(), composedGlyph);

  it('is ready for one Chinese character, radical or stroke', () => {
    for (const input of ['言', ' 木 ', '𠀀', '⺼', '〇', '㇀']) {
      expect(isComponentInputReady(input, registry)).toBe(true);
    }
  });

  it('waits while Latin is still waiting to become a character', () => {
    for (const input of ['', ' ', 'y', 'ya', 'yan', '5', 'ｙ']) {
      expect(isComponentInputReady(input, registry)).toBe(false);
    }
  });

  it('waits while two characters are there, as when a binome was typed to reach one', () => {
    expect(isComponentInputReady('言語', registry)).toBe(false);
  });

  it('is ready for the id of a glyph already in the project, but not for half of one', () => {
    expect(isComponentInputReady('chhiv-0001', registry)).toBe(true);
    expect(isComponentInputReady('chhiv-00', registry)).toBe(false);
    expect(isComponentInputReady('chhiv-0002', registry)).toBe(false);
  });

  it('needs every box of a composition, nested ones included', () => {
    const leaf = (input: string): ComposerSlot => ({ kind: 'leaf', input });
    const nested: ComposerSlot = {
      kind: 'nested',
      operator: '⿱',
      parts: [leaf('日'), leaf('ri')],
    };
    expect(isSlotReady(leaf('言'), registry)).toBe(true);
    expect(isSlotReady(nested, registry)).toBe(false);
    nested.parts[1] = leaf('月');
    expect(isSlotReady(nested, registry)).toBe(true);
  });
});

describe('previewComposerTree: encoded character follows the drawn form', () => {
  const empty = { glyphs: [] } as never;
  it('proposes 𠞊 for 差 + 刀, which is drawn as 刂 on the right', () => {
    const preview = previewComposerTree(
      '⿰',
      [
        { kind: 'leaf', input: '差' },
        { kind: 'leaf', input: '刀' },
      ],
      empty,
    );
    expect(preview.existingUnicodeChar).toBe('𠞊');
  });
  it('proposes 𱐡 when the exact 刀 is kept', () => {
    const preview = previewComposerTree(
      '⿰',
      [
        { kind: 'leaf', input: '差' },
        { kind: 'leaf', input: '刀', exactForm: true },
      ],
      empty,
    );
    expect(preview.existingUnicodeChar).toBe('𱐡');
  });
});
