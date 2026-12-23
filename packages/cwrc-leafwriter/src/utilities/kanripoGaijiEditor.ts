import $ from 'jquery';

import type Writer from '../js/Writer';
import { handleGraphics } from '../js/schema/mappings/utitlities';
import { assetDirForDocument, joinPath, relativeAssetUrl } from './assetPaths';
import { blobToUint8Array, getClipboardImageFile, pickImageFile } from './clipboardImage';

export { blobToUint8Array, getClipboardImageFile, pickImageFile };

export interface KanripoGaijiContext {
  gElement: Element;
  graphicElement: Element;
  gaijiId: string;
}

const GAIJI_DIR = '_gaiji';

export const gaijiDirForDocument = (documentPath: string): string =>
  assetDirForDocument(documentPath, GAIJI_DIR);

export const relativeGaijiUrl = (fileName: string): string => relativeAssetUrl(GAIJI_DIR, fileName);

export const resolveKanripoGaijiContext = (
  element: Element | null | undefined,
): KanripoGaijiContext | null => {
  if (!element) return null;

  let graphicElement: Element | null = null;
  let gElement: Element | null = null;

  if (element.getAttribute('_tag') === 'graphic') {
    graphicElement = element;
    gElement = element.parentElement;
  } else if (element.getAttribute('_tag') === 'g' && element.getAttribute('type') === 'kanripo') {
    gElement = element;
    graphicElement = element.querySelector('[_tag="graphic"], [_tag="GRAPHIC"]');
  }

  if (!gElement || !graphicElement) return null;
  if (gElement.getAttribute('_tag') !== 'g' || gElement.getAttribute('type') !== 'kanripo')
    return null;

  const gaijiId = gElement.getAttribute('n') || '';
  if (!gaijiId) return null;

  return { gElement, graphicElement, gaijiId };
};

export const generatePastedGaijiFileName = (): string => `paste-${Date.now().toString(36)}.png`;

export const saveGaijiImageBytes = async (
  bytes: Uint8Array,
  fileName: string,
): Promise<string | null> => {
  const docPath = window.__leafWriterProject?.getActiveFilePath?.();
  const api = window.electronAPI;
  if (!docPath || !api?.writeBinaryFile || !api.ensureDirectory) return null;

  const dir = gaijiDirForDocument(docPath);
  await api.ensureDirectory(dir);
  const absolute = joinPath(dir, fileName);
  await api.writeBinaryFile(absolute, bytes);
  return relativeGaijiUrl(fileName);
};

export const graphicHeightEm = (graphicElement: Element, writer: Writer): string => {
  const fromDom = graphicElement.getAttribute('height')?.trim();
  if (fromDom) return fromDom;
  const fromAttrs = writer.tagger.getAttributesForTag(graphicElement).height;
  return typeof fromAttrs === 'string' && fromAttrs.trim() ? fromAttrs.trim() : '1em';
};

const refreshGraphicElement = (writer: Writer, graphicElement: Element) => {
  const $graphic = $(graphicElement);
  $graphic.removeClass('lw-inline-graphic lw-kanripo-gaiji');
  $graphic.removeAttr('style');
  $graphic.removeAttr('contenteditable');
  graphicElement.parentElement?.classList.remove('lw-kanripo-gaiji-wrap');
  if (graphicElement.parentElement?.getAttribute('type') === 'kanripo') {
    graphicElement.parentElement.removeAttribute('style');
  }
  handleGraphics($graphic, {
    documentFilePath: window.__leafWriterProject?.getActiveFilePath?.() ?? null,
  });
};

export const updateKanripoGaijiHeight = (
  writer: Writer,
  graphicElement: Element,
  heightEm: string,
): void => {
  writer.tagger.setAttributesForTag(graphicElement, {
    ...writer.tagger.getAttributesForTag(graphicElement),
    height: heightEm,
  });
  refreshGraphicElement(writer, graphicElement);
  writer.editor?.undoManager.add();
  writer.event('contentChanged').publish();
};

export const replaceKanripoGaijiImage = async (
  writer: Writer,
  graphicElement: Element,
  file: File,
): Promise<boolean> => {
  const bytes = await blobToUint8Array(file);
  const relativeUrl = await saveGaijiImageBytes(bytes, generatePastedGaijiFileName());
  if (!relativeUrl) return false;

  writer.tagger.setAttributesForTag(graphicElement, {
    ...writer.tagger.getAttributesForTag(graphicElement),
    url: relativeUrl,
  });
  refreshGraphicElement(writer, graphicElement);
  writer.event('contentChanged').publish();
  return true;
};
