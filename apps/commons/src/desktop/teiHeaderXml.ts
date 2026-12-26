export const TEI_NS = 'http://www.tei-c.org/ns/1.0';

/** Header leaf paths stored as attributes rather than text content (TEI P5). */
const HEADER_ATTRIBUTE_PATHS: Record<string, string> = {
  'profileDesc/langUsage/language': 'ident',
};

const LANGUAGE_NAME_TO_IDENT: Record<string, string> = {
  english: 'eng',
  french: 'fre',
  fran: 'fre',
  german: 'deu',
  deutsch: 'deu',
  spanish: 'spa',
  italian: 'ita',
  latin: 'lat',
  greek: 'grc',
  arabic: 'ara',
  chinese: 'chi',
  japanese: 'jpn',
  portuguese: 'por',
  dutch: 'nld',
  russian: 'rus',
};

export const normalizeLanguageIdent = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return '';

  if (/^[a-z]{2,3}$/i.test(trimmed)) return trimmed.toLowerCase();

  // BCP-47 tags with subtags (zh-Hant, en-US, …): keep whole, canonical case.
  if (/^[a-z]{2,3}(-[a-z0-9]{2,8})+$/i.test(trimmed)) {
    return trimmed
      .split('-')
      .map((subtag, i) => {
        if (i === 0) return subtag.toLowerCase();
        if (subtag.length === 4) return subtag[0].toUpperCase() + subtag.slice(1).toLowerCase();
        if (subtag.length === 2) return subtag.toUpperCase();
        return subtag.toLowerCase();
      })
      .join('-');
  }

  const mapped = LANGUAGE_NAME_TO_IDENT[trimmed.toLowerCase()];
  if (mapped) return mapped;

  return trimmed.toLowerCase().slice(0, 3);
};

export const findTeiHeader = (doc: Document): Element | null => {
  const tei = doc.documentElement;
  if (!tei) return null;
  const header =
    tei.getElementsByTagNameNS(TEI_NS, 'teiHeader')[0] ?? tei.getElementsByTagName('teiHeader')[0];
  return header ?? null;
};

/** TEI fileDesc paths — stored relative to teiHeader for UI/metadata. */
const FILE_DESC_CONTAINER_PATHS = new Set(['titleStmt', 'sourceDesc', 'publicationStmt']);

/** Leaf paths that must stay as an empty <p/> rather than being removed when cleared. */
const TEI_PARAGRAPH_PATHS = new Set([
  'sourceDesc/p',
  'publicationStmt/p',
  'encodingDesc/projectDesc/p',
]);

const findFileDesc = (header: Element): Element | null =>
  header.getElementsByTagNameNS(TEI_NS, 'fileDesc')[0] ??
  header.getElementsByTagName('fileDesc')[0] ??
  null;

const findDirectChild = (parent: Element, localName: string): Element | null => {
  for (const child of Array.from(parent.children)) {
    if (child.localName === localName || child.nodeName === localName) return child;
  }
  return null;
};

export const ensurePath = (root: Element, parts: string[]): Element => {
  let current: Element = root;
  if (parts.length > 0 && FILE_DESC_CONTAINER_PATHS.has(parts[0]!)) {
    const fileDesc = findFileDesc(root);
    if (fileDesc) current = fileDesc;
  }

  for (const part of parts) {
    let child = findDirectChild(current, part);
    if (!child) {
      child = root.ownerDocument!.createElementNS(TEI_NS, part);
      appendHeaderChild(current, child);
    }
    current = child;
  }
  return current;
};

export const getHeaderPathValue = (header: Element, teiPath: string): string => {
  const parts = teiPath.split('/').filter(Boolean);
  const leaf = parts.pop();
  if (!leaf) return '';

  let current: Element = header;
  for (const part of parts) {
    const next =
      current.getElementsByTagNameNS(TEI_NS, part)[0] ?? current.getElementsByTagName(part)[0];
    if (!next) return '';
    current = next;
  }

  const node =
    current.getElementsByTagNameNS(TEI_NS, leaf)[0] ?? current.getElementsByTagName(leaf)[0];
  if (!node) return '';

  const attrName = HEADER_ATTRIBUTE_PATHS[teiPath];
  if (attrName) {
    return node.getAttribute(attrName) ?? '';
  }

  return node.textContent ?? '';
};

export const setHeaderPathValue = (header: Element, teiPath: string, value: string) => {
  const parts = teiPath.split('/').filter(Boolean);
  const leaf = parts.pop();
  if (!leaf) return;
  const parent = parts.length ? ensurePath(header, parts) : header;
  let node = parent.getElementsByTagNameNS(TEI_NS, leaf)[0] ?? parent.getElementsByTagName(leaf)[0];
  if (!node) {
    node = header.ownerDocument!.createElementNS(TEI_NS, leaf);
    appendHeaderChild(parent, node);
  }

  const attrName = HEADER_ATTRIBUTE_PATHS[teiPath];
  if (attrName) {
    const attrValue =
      teiPath === 'profileDesc/langUsage/language' ? normalizeLanguageIdent(value) : value.trim();
    if (attrValue) {
      node.setAttribute(attrName, attrValue);
    } else {
      node.removeAttribute(attrName);
    }
    if (normalizeLanguageIdent(node.textContent ?? '') !== attrValue) node.textContent = '';
    return;
  }

  node.textContent = value;
};

const PUBLICATION_STMT_AGENCY_ORDER = ['publisher', 'distributor', 'authority'];
const PUBLICATION_STMT_DETAIL_ORDER = ['address', 'date', 'pubPlace', 'idno', 'availability'];
const PUBLICATION_STMT_ORDER = [...PUBLICATION_STMT_AGENCY_ORDER, ...PUBLICATION_STMT_DETAIL_ORDER];

const isPublicationStmtAgency = (localName: string): boolean =>
  PUBLICATION_STMT_AGENCY_ORDER.includes(localName);

/** A new publicationStmt child goes in its usual place; existing children are not moved. */
const appendHeaderChild = (parent: Element, child: Element) => {
  const index = PUBLICATION_STMT_ORDER.indexOf(child.localName);
  const next =
    parent.localName === 'publicationStmt' && index !== -1
      ? Array.from(parent.children).find(
          (sibling) => PUBLICATION_STMT_ORDER.indexOf(sibling.localName) > index,
        )
      : undefined;
  parent.insertBefore(child, next ?? null);
};

const teiChild = (header: Element, localName: string): Element | null =>
  header.getElementsByTagNameNS(TEI_NS, localName)[0] ??
  header.getElementsByTagName(localName)[0] ??
  null;

/** No attributes and nothing inside but white space: a comment counts as content. */
const isBlank = (element: Element): boolean =>
  element.attributes.length === 0 &&
  Array.from(element.childNodes).every(
    (node) => node.nodeType === Node.TEXT_NODE && !(node.textContent ?? '').trim(),
  );

/** Wrap loose text in a `<p>`. Only when there are no element children: a `<p>` cannot sit
 * beside structured content. */
const wrapLooseText = (container: Element) => {
  if (container.children.length > 0 || !(container.textContent ?? '').trim()) return;
  const paragraph = container.ownerDocument!.createElementNS(TEI_NS, 'p');
  while (container.firstChild) paragraph.appendChild(container.firstChild);
  container.appendChild(paragraph);
};

/** Keep publicationStmt valid: drop blank `<p/>` placeholders beside structured content, and put
 * a publisher, distributor or authority first. Nothing with content or attributes is removed. */
const tidyPublicationStmt = (publicationStmt: Element) => {
  const children = Array.from(publicationStmt.children);
  const structured = children.filter((child) => child.localName !== 'p');
  if (structured.length === 0) return;

  for (const child of children) {
    if (child.localName === 'p' && isBlank(child)) publicationStmt.removeChild(child);
  }

  const first = publicationStmt.firstElementChild!;
  if (first.localName === 'p' || isPublicationStmtAgency(first.localName)) return;

  const agencies = structured.filter((child) => isPublicationStmtAgency(child.localName));
  // With several agencies, each owns the details after it: leave that order alone.
  if (agencies.length > 1) return;
  publicationStmt.insertBefore(
    agencies[0] ?? publicationStmt.ownerDocument!.createElementNS(TEI_NS, 'publisher'),
    first,
  );
};

/** Add `@ident` to a `<language>` whose text names a language we know. The text stays. */
const addLanguageIdents = (header: Element) => {
  for (const language of Array.from(header.getElementsByTagName('*'))) {
    if (language.localName !== 'language' || language.getAttribute('ident')) continue;
    const ident = LANGUAGE_NAME_TO_IDENT[(language.textContent ?? '').trim().toLowerCase()];
    if (ident) language.setAttribute('ident', ident);
  }
};

/**
 * The optional header tidying (Settings, off by default). It adds and reorders, and never
 * removes anything that has content or attributes. Returns `xml` itself when nothing changes.
 */
export const tidyTeiHeader = (xml: string): string => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return xml;

  const header = findTeiHeader(doc);
  if (!header) return xml;

  const before = new XMLSerializer().serializeToString(doc);
  addLanguageIdents(header);
  for (const name of ['sourceDesc', 'publicationStmt']) {
    const container = teiChild(header, name);
    if (container) wrapLooseText(container);
  }
  const publicationStmt = teiChild(header, 'publicationStmt');
  if (publicationStmt) tidyPublicationStmt(publicationStmt);

  const after = new XMLSerializer().serializeToString(doc);
  return after === before ? xml : after;
};

export const clearHeaderPath = (header: Element, teiPath: string) => {
  const parts = teiPath.split('/').filter(Boolean);
  const leaf = parts.pop();
  if (!leaf) return;
  let current: Element = header;
  for (const part of parts) {
    const next =
      current.getElementsByTagNameNS(TEI_NS, part)[0] ?? current.getElementsByTagName(part)[0];
    if (!next) return;
    current = next;
  }
  const node =
    current.getElementsByTagNameNS(TEI_NS, leaf)[0] ?? current.getElementsByTagName(leaf)[0];
  node?.parentNode?.removeChild(node);
};

export const applyHeaderPathUpdates = (
  xml: string,
  updates: { path: string; value: string }[],
  options?: { clearPaths?: string[]; skipPaths?: Set<string> },
): string => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return xml;

  const header = findTeiHeader(doc);
  if (!header) return xml;

  const edits = [
    ...updates.map(({ path, value }) => ({ path, value: value.trim() })),
    ...(options?.clearPaths ?? []).map((path) => ({ path, value: '' })),
  ].filter(({ path, value }) => {
    if (options?.skipPaths?.has(path)) return false;
    // An unchanged field is left alone: rewriting it would flatten any markup inside it.
    const next = HEADER_ATTRIBUTE_PATHS[path] ? normalizeLanguageIdent(value) : value;
    return getHeaderPathValue(header, path).trim() !== next;
  });
  if (edits.length === 0) return xml;

  for (const { path, value } of edits) {
    if (value || TEI_PARAGRAPH_PATHS.has(path)) {
      setHeaderPathValue(header, path, value);
    } else {
      clearHeaderPath(header, path);
    }
  }

  const touched = (name: string) => edits.some(({ path }) => path.startsWith(`${name}/`));
  const publicationStmt = teiChild(header, 'publicationStmt');
  if (publicationStmt && touched('publicationStmt')) {
    tidyPublicationStmt(publicationStmt);
    if (!publicationStmt.firstElementChild) {
      publicationStmt.appendChild(doc.createElementNS(TEI_NS, 'publisher'));
    }
  }
  const sourceDesc = teiChild(header, 'sourceDesc');
  if (sourceDesc && touched('sourceDesc') && !sourceDesc.firstElementChild) {
    sourceDesc.appendChild(doc.createElementNS(TEI_NS, 'p'));
  }

  return new XMLSerializer().serializeToString(doc);
};

export const readHeaderPathValues = (xml: string, paths: string[]): Record<string, string> => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return Object.fromEntries(paths.map((path) => [path, '']));
  }

  const header = findTeiHeader(doc);
  if (!header) {
    return Object.fromEntries(paths.map((path) => [path, '']));
  }

  const values: Record<string, string> = {};
  for (const path of paths) {
    values[path] = getHeaderPathValue(header, path);
  }
  return values;
};

export const hasTeiHeader = (xml: string): boolean => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return false;
  return Boolean(findTeiHeader(doc));
};

const findTeiText = (tei: Element): Element | null =>
  tei.getElementsByTagNameNS(TEI_NS, 'text')[0] ?? tei.getElementsByTagName('text')[0] ?? null;

/** Loose text nodes directly under header elements that forbid raw text (e.g. publicationStmt). */
export const inspectHeaderLooseText = (
  xml: string,
): { hasHeader: boolean; publicationStmt: boolean; sourceDesc: boolean } => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return { hasHeader: false, publicationStmt: false, sourceDesc: false };
  }

  const header = findTeiHeader(doc);
  if (!header) {
    return { hasHeader: false, publicationStmt: false, sourceDesc: false };
  }

  const hasLooseText = (localName: string): boolean => {
    const el =
      header!.getElementsByTagNameNS(TEI_NS, localName)[0] ??
      header!.getElementsByTagName(localName)[0];
    if (!el) return false;
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE && (child.textContent ?? '').trim().length > 0) {
        return true;
      }
    }
    return false;
  };

  return {
    hasHeader: true,
    publicationStmt: hasLooseText('publicationStmt'),
    sourceDesc: hasLooseText('sourceDesc'),
  };
};

/** Remove teiHeader from TEI XML before loading into the WYSIWYG editor (header stays file-only). */
export const stripTeiHeaderForVisualEditor = (xml: string): string => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return xml;

  const header = findTeiHeader(doc);
  if (!header) return xml;

  header.parentNode?.removeChild(header);

  return new XMLSerializer().serializeToString(doc);
};

/** Merge WYSIWYG body edits with the stored file header (metadata + revision stamp). */
export const mergeEditorBodyWithStoredHeader = (editorXml: string, storedXml: string): string => {
  const parser = new DOMParser();
  const editorDoc = parser.parseFromString(editorXml, 'application/xml');
  const storedDoc = parser.parseFromString(storedXml, 'application/xml');
  if (editorDoc.querySelector('parsererror')) return editorXml;
  if (storedDoc.querySelector('parsererror')) return editorXml;

  const storedTei = storedDoc.documentElement;
  const editorTei = editorDoc.documentElement;
  if (!storedTei || !editorTei) return editorXml;

  const editorText = findTeiText(editorTei);
  const storedText = findTeiText(storedTei);

  if (editorText && storedText) {
    storedTei.replaceChild(storedDoc.importNode(editorText, true), storedText);
  } else if (editorText && !storedText) {
    storedTei.appendChild(storedDoc.importNode(editorText, true));
  }

  return new XMLSerializer().serializeToString(storedDoc);
};

/** Reattach the stored file header to body-only editor XML, for Visual-mode RelaxNG validation
 * and for the Source buffer. The buffer can be saved back to the file, so no header element may be
 * dropped or rewritten here. Source-mode validation must not use this — validate the Monaco buffer as-is. */
export const mergeStoredHeaderForValidation = (editorXml: string, storedXml: string): string => {
  if (!storedXml || !/<teiHeader[\s>]/i.test(storedXml)) return editorXml;
  return mergeEditorBodyWithStoredHeader(stripTeiHeaderForVisualEditor(editorXml), storedXml);
};
