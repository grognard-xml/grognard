import { reloadTabFromDisk } from './actions';

jest.mock('@src/desktop/resolveDocumentSchemas', () => ({
  prepareDesktopDocument: async (_filePath: string, content: string) => ({ content, schemas: [] }),
}));
jest.mock('@src/desktop/registerDesktopSchemas', () => ({ registerDesktopSchemas: jest.fn() }));

const file = `<?xml version="1.0" encoding="UTF-8"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0"><teiHeader><fileDesc><titleStmt><title>T</title></titleStmt><publicationStmt><publisher>P</publisher><date>2026</date><distributor>D</distributor><p>Note</p></publicationStmt><sourceDesc>Born digital</sourceDesc></fileDesc><profileDesc><langUsage><language>Classical Chinese</language></langUsage></profileDesc></teiHeader><text><body><p>Body</p></body></text></TEI>`;

const open = async () => {
  window.electronAPI = { readFile: async () => file } as unknown as typeof window.electronAPI;
  const state = {
    project: {
      isProjectReady: true,
      rootPath: '/project',
      projectSchemas: [],
      activeTabPath: null,
      openTabs: [{ filePath: '/project/a.xml', content: '' }],
    },
  };

  await reloadTabFromDisk({ state, actions: {} } as never, '/project/a.xml');
  return state.project.openTabs[0]!.content;
};

afterEach(() => localStorage.clear());

test('opening a file leaves its header as it is on disk', async () => {
  expect(await open()).toBe(file);
});

test('with header tidying turned on, opening a file still removes nothing', async () => {
  localStorage.setItem('tidyTeiHeader', 'true');
  const content = await open();
  expect(content).toContain(
    '<publisher>P</publisher><date>2026</date><distributor>D</distributor>',
  );
  expect(content).toContain('<p>Note</p>');
  expect(content).toContain('<sourceDesc><p>Born digital</p></sourceDesc>');
  expect(content).toContain('<language>Classical Chinese</language>');
});
