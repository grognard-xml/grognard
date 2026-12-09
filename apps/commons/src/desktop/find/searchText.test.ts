import { setActiveProjectBundle } from '../activeProjectBundle';
import type { ProjectBundle } from '../projectTypes';
import type { OpenTab } from '@src/overmind/project/state';
import { collectXmlFiles } from '../xpath/collectXmlFiles';
import { resolveTextHitInXml } from './resolveTextHitInXml';
import { searchText } from './searchText';

jest.mock('../xpath/collectXmlFiles', () => ({ collectXmlFiles: jest.fn() }));

const bundle = {
  config: { version: 1 as const, name: 'test' },
  projectFilePath: '/proj/jean-baptiste.project.json',
  rootPath: '/proj',
};

const translationSettingsJson = JSON.stringify({
  version: 1,
  alignmentUnit: 'p',
  languages: [{ code: 'fr', label: 'Français' }],
  lockedAt: new Date().toISOString(),
});

describe('searchText currentFile scope with translation companions', () => {
  const originalElectronAPI = window.electronAPI;

  beforeEach(() => {
    setActiveProjectBundle(bundle as ProjectBundle);
  });

  afterEach(() => {
    window.electronAPI = originalElectronAPI;
    setActiveProjectBundle(null);
  });

  const mockReadFile = (files: Record<string, string>) =>
    jest.fn(async (filePath: string) => {
      if (filePath in files) return files[filePath];
      throw new Error('ENOENT');
    });

  test('finds a match inside the companion translation file, not just the open source tab', async () => {
    window.electronAPI = {
      ...originalElectronAPI,
      readFile: mockReadFile({
        '/proj/schema/translation-settings.json': translationSettingsJson,
        '/proj/chapter1.fr.translation.xml':
          '<translation xml:lang="fr"><p>Un mauvais chaton.</p></translation>',
      }),
    } as unknown as typeof window.electronAPI;

    const { results, totalMatches } = await searchText({
      activeTabPath: '/proj/chapter1.xml',
      docScope: 'both',
      openTabs: [
        {
          filePath: '/proj/chapter1.xml',
          content: '<TEI><body><p>A bad kitten.</p></body></TEI>',
        } as unknown as OpenTab,
      ],
      query: 'chaton',
      rootPath: '/proj',
      scope: 'currentFile',
      useRegex: false,
    });

    expect(totalMatches).toBe(1);
    expect(results).toHaveLength(1);
    expect(results[0]?.filePath).toBe('/proj/chapter1.fr.translation.xml');
  });

  test('docScope "source" excludes the companion file even if it matches', async () => {
    window.electronAPI = {
      ...originalElectronAPI,
      readFile: mockReadFile({
        '/proj/schema/translation-settings.json': translationSettingsJson,
        '/proj/chapter1.fr.translation.xml':
          '<translation xml:lang="fr"><p>Un mauvais chaton.</p></translation>',
      }),
    } as unknown as typeof window.electronAPI;

    const { results, totalMatches } = await searchText({
      activeTabPath: '/proj/chapter1.xml',
      docScope: 'source',
      openTabs: [
        {
          filePath: '/proj/chapter1.xml',
          content: '<TEI><body><p>A bad chaton.</p></body></TEI>',
        } as unknown as OpenTab,
      ],
      query: 'chaton',
      rootPath: '/proj',
      scope: 'currentFile',
      useRegex: false,
    });

    expect(totalMatches).toBe(1);
    expect(results).toHaveLength(1);
    expect(results[0]?.filePath).toBe('/proj/chapter1.xml');
  });

  test('docScope "translation" excludes the source file even if it matches', async () => {
    window.electronAPI = {
      ...originalElectronAPI,
      readFile: mockReadFile({
        '/proj/schema/translation-settings.json': translationSettingsJson,
        '/proj/chapter1.fr.translation.xml':
          '<translation xml:lang="fr"><p>Un mauvais chaton.</p></translation>',
      }),
    } as unknown as typeof window.electronAPI;

    const { results, totalMatches } = await searchText({
      activeTabPath: '/proj/chapter1.xml',
      docScope: 'translation',
      openTabs: [
        {
          filePath: '/proj/chapter1.xml',
          content: '<TEI><body><p>A bad chaton.</p></body></TEI>',
        } as unknown as OpenTab,
      ],
      query: 'chaton',
      rootPath: '/proj',
      scope: 'currentFile',
      useRegex: false,
    });

    expect(totalMatches).toBe(1);
    expect(results).toHaveLength(1);
    expect(results[0]?.filePath).toBe('/proj/chapter1.fr.translation.xml');
  });
});

describe('searchText project scope with open files (#63)', () => {
  const originalElectronAPI = window.electronAPI;

  afterEach(() => {
    window.electronAPI = originalElectronAPI;
  });

  test('an open file is searched as its tab holds it, so result offsets resolve against the tab', async () => {
    // The Visual editor re-serializes the document, so the open tab and the disk copy differ in
    // layout. A result click resolves offsets against the tab; disk offsets land elsewhere.
    const disk =
      '<TEI>\n  <text>\n    <body>\n      <p>alpha</p>\n      <p>beta</p>\n    </body>\n  </text>\n</TEI>';
    const tab = '<TEI><text><body><p>alpha</p><p>beta</p></body></text></TEI>';
    window.electronAPI = {
      ...originalElectronAPI,
      readFile: jest.fn(async () => disk),
    } as unknown as typeof window.electronAPI;
    jest.mocked(collectXmlFiles).mockResolvedValue(['/proj/chapter1.xml']);

    const { results } = await searchText({
      activeTabPath: null,
      openTabs: [{ filePath: '/proj/chapter1.xml', content: tab } as unknown as OpenTab],
      query: 'beta',
      rootPath: '/proj',
      scope: 'project',
      useRegex: false,
    });

    const hit = results[0]?.matches[0];
    expect(hit).toBeDefined();
    expect(tab.slice(hit!.start, hit!.end)).toBe('beta');
    expect(resolveTextHitInXml(tab, hit!.start, hit!.end)?.teiXPath).toBe(
      '/TEI[1]/text[1]/body[1]/p[2]',
    );
  });
});
