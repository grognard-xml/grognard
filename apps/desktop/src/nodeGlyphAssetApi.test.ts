import fs from 'fs/promises';
import Jimp from 'jimp';
import os from 'os';
import path from 'path';
import { convertKanripoGaiji } from '../../commons/src/desktop/documentImportGaiji';
import { nodeGlyphAssetApi } from './nodeGlyphAssetApi';

/** The Kanripo import runs in the main process: no DOM, no `window.electronAPI`. */
it('converts Kanripo gaiji to <g ref> plus <charDecl> without a DOM', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gaiji-'));
  const image = new Jimp(32, 32, 0xffffffff);
  image.scan(8, 8, 16, 16, (_x, _y, index) => image.bitmap.data.fill(0, index, index + 3));
  await fs.mkdir(path.join(dir, '_gaiji'));
  await fs.writeFile(
    path.join(dir, '_gaiji', 'KR0001.png'),
    await image.getBufferAsync(Jimp.MIME_PNG),
  );

  const result = await convertKanripoGaiji({
    api: nodeGlyphAssetApi,
    readBytes: async (filePath) => new Uint8Array(await fs.readFile(filePath)),
    gaijiDir: path.join(dir, '_gaiji'),
    mode: 'charDecl',
    outputPath: path.join(dir, 'juan.xml'),
    xml:
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<TEI xmlns="http://www.tei-c.org/ns/1.0"><teiHeader><fileDesc><titleStmt><title>t</title></titleStmt>' +
      '<publicationStmt><p>p</p></publicationStmt><sourceDesc><p>s</p></sourceDesc></fileDesc></teiHeader>' +
      '<text><body><p>a<g type="kanripo" n="KR0001"><graphic url="_gaiji/KR0001.png" height="1em"/></g>b</p></body></text></TEI>',
  });

  expect(result).toMatchObject({ converted: 1, failed: 0 });
  expect(result.xml).toMatch(/<p>a<g type="glyph" n="(glyph-\w+)" ref="#\1"\/>b<\/p>/);
  expect(result.xml).toContain('<mapping type="kanripo">KR0001</mapping>');
  await fs.rm(dir, { recursive: true, force: true });
});
