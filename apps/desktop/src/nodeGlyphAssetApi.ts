import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import fs from 'fs/promises';
import type { GlyphAssetApi } from '../../../packages/cwrc-leafwriter/src/utilities/gaijiImport';
import { setGlyphDomImpl } from '../../../packages/cwrc-leafwriter/src/utilities/glyphCharDecl';
import { vectorizeGlyphImage } from './glyphVectorize';

// The header declaration is written with a DOM, which the main process lacks.
setGlyphDomImpl({ DOMParser: DOMParser as never, XMLSerializer: XMLSerializer as never });

/**
 * Main-process stand-in for the renderer's `window.electronAPI` when turning images into glyphs.
 * Typed `Required`: a missing method makes every conversion return null, which leaves the
 * importer's `<g><graphic/></g>` in the document (not valid TEI).
 */
export const nodeGlyphAssetApi: Required<GlyphAssetApi> = {
  ensureDirectory: async (dir) => {
    await fs.mkdir(dir, { recursive: true });
  },
  vectorizeGlyphImage: (bytes) => vectorizeGlyphImage(bytes),
  writeBinaryFile: async (filePath, bytes) => {
    await fs.writeFile(filePath, Buffer.from(bytes));
  },
  writeFile: async (filePath, content) => {
    await fs.writeFile(filePath, content, 'utf8');
  },
};
