import { findTeiHeader, TEI_NS } from './teiHeaderXml';

/**
 * Structured TEI source description for the per-file metadata panel.
 *
 * Mapping (TEI P5 standard practice):
 * - Book title      → fileDesc/titleStmt/title AND sourceDesc/biblStruct/monogr/title
 * - Authors         → fileDesc/titleStmt/author[@ref] AND monogr/author[@ref]
 * - Year (work)     → profileDesc/creation/date[@when | @notBefore/@notAfter]
 * - Edition         → sourceDesc/biblStruct/monogr/edition
 * - Year of edition → sourceDesc/biblStruct/monogr/imprint/date[@when]
 * - Transcription source (free text) → sourceDesc/biblStruct/note
 *
 * Legacy files store free-text source in sourceDesc/p; it is read as the
 * transcription source and migrated into biblStruct/note on the next apply.
 *
 * Format (CHHIV: book/slips/boards - 書/簡/牘) is a physical-carrier fact,
 * which in TEI belongs under sourceDesc/msDesc/physDesc/objectDesc/@form -
 * but msDesc is only defined by the "TEI All" schema (confirmed by reading
 * the RNG directly; CBETA, TEI Lite, and the others don't have it at all),
 * and even there it requires a mandatory msIdentifier as msDesc's first
 * child. So: proper TEI (msDesc/physDesc/objectDesc/@form, with an empty
 * but schema-valid msIdentifier placeholder) when the active schema is TEI
 * All, and a plain sourceDesc/biblStruct/note[@type="format"] sibling
 * everywhere else - same mechanism the existing sourceNote already uses,
 * just distinguished by @type. Reading checks both locations regardless of
 * the current schema, since a file may have been created under a different
 * one than it's opened under.
 */

export type SourceFormat = 'book' | 'slips' | 'boards';

export interface SourceAuthor {
  name: string;
  /** Authority URI (Wikidata/VIAF/…) carried on author/@ref. */
  ref?: string;
  /** Local-only entities.xml id (bare, e.g. "person-000100"), carried on author/@key. */
  key?: string;
}

export interface SourceWorkDate {
  /** Exact year — mutually exclusive with notBefore/notAfter. */
  when?: string;
  notBefore?: string;
  notAfter?: string;
}

export interface SourceDescription {
  title: string;
  /** Authority URI (Wikidata/VIAF/…) carried on title/@ref. */
  titleRef?: string;
  /** Local-only entities.xml id (bare, e.g. "work-000010"), carried on title/@key. */
  titleKey?: string;
  authors: SourceAuthor[];
  workDate: SourceWorkDate;
  edition: string;
  editionDate: string;
  sourceNote: string;
  format?: SourceFormat;
}

export const emptySourceDescription = (): SourceDescription => ({
  title: '',
  titleRef: undefined,
  titleKey: undefined,
  authors: [],
  workDate: {},
  edition: '',
  editionDate: '',
  sourceNote: '',
  format: undefined,
});

const SOURCE_FORMATS: readonly SourceFormat[] = ['book', 'slips', 'boards'];
const isSourceFormat = (value: string): value is SourceFormat =>
  (SOURCE_FORMATS as readonly string[]).includes(value);

const childNS = (parent: Element, localName: string): Element | null => {
  for (const child of Array.from(parent.children)) {
    if (child.localName === localName) return child;
  }
  return null;
};

const childrenNS = (parent: Element, localName: string): Element[] =>
  Array.from(parent.children).filter((child) => child.localName === localName);

const descendantNS = (root: Element, localName: string): Element | null =>
  root.getElementsByTagNameNS(TEI_NS, localName)[0] ??
  root.getElementsByTagName(localName)[0] ??
  null;

const readAuthor = (el: Element): SourceAuthor => {
  const name = el.textContent?.trim() ?? '';
  let ref = el.getAttribute('ref') ?? undefined;
  const key = el.getAttribute('key') ?? undefined;
  if (!ref && !key) {
    const legacyN = (el.getAttribute('n') ?? '').trim();
    if (/^\d+$/.test(legacyN)) {
      ref = `NORBERT:person-${legacyN}`;
    } else {
      const wikidataRef = legacyN.match(/^(?:Q\d+|https?:\/\/.*)$/i) ? legacyN : '';
      if (wikidataRef.startsWith('http')) ref = wikidataRef;
      else if (/^Q\d+$/i.test(wikidataRef)) {
        ref = `https://www.wikidata.org/entity/${wikidataRef.toUpperCase()}`;
      }
    }
  }
  return { name, ref, key };
};

const readAuthors = (parent: Element): SourceAuthor[] =>
  childrenNS(parent, 'author')
    .map(readAuthor)
    .filter((author) => author.name);

export const readSourceDescription = (header: Element): SourceDescription => {
  const result = emptySourceDescription();

  const fileDesc = descendantNS(header, 'fileDesc');
  const titleStmt = fileDesc ? childNS(fileDesc, 'titleStmt') : null;
  const sourceDesc = fileDesc ? childNS(fileDesc, 'sourceDesc') : null;
  const biblStruct = sourceDesc ? childNS(sourceDesc, 'biblStruct') : null;
  const monogr = biblStruct ? childNS(biblStruct, 'monogr') : null;

  const titleStmtTitle = titleStmt?.getElementsByTagNameNS(TEI_NS, 'title')[0];
  const monogrTitle = monogr ? childNS(monogr, 'title') : null;
  const titleEl = titleStmtTitle ?? monogrTitle;

  result.title = titleEl?.textContent?.trim() ?? '';
  result.titleRef = titleEl?.getAttribute('ref') ?? undefined;
  result.titleKey = titleEl?.getAttribute('key') ?? undefined;

  const titleAuthors = titleStmt ? readAuthors(titleStmt) : [];
  result.authors = titleAuthors.length > 0 ? titleAuthors : monogr ? readAuthors(monogr) : [];

  const profileDesc = descendantNS(header, 'profileDesc');
  const creation = profileDesc ? childNS(profileDesc, 'creation') : null;
  const creationDate = creation ? childNS(creation, 'date') : null;
  if (creationDate) {
    const when = creationDate.getAttribute('when') ?? '';
    const notBefore = creationDate.getAttribute('notBefore') ?? '';
    const notAfter = creationDate.getAttribute('notAfter') ?? '';
    if (notBefore || notAfter) {
      result.workDate = { notBefore: notBefore || undefined, notAfter: notAfter || undefined };
    } else if (when || creationDate.textContent?.trim()) {
      result.workDate = { when: when || creationDate.textContent?.trim() };
    }
  }

  if (monogr) {
    result.edition = childNS(monogr, 'edition')?.textContent?.trim() ?? '';
    const imprint = childNS(monogr, 'imprint');
    const imprintDate = imprint ? childNS(imprint, 'date') : null;
    result.editionDate = imprintDate ? readEditionDate(imprintDate) : '';
  }

  if (biblStruct) {
    const notes = childrenNS(biblStruct, 'note');
    result.sourceNote =
      notes.find((note) => note.getAttribute('type') !== 'format')?.textContent?.trim() ?? '';
    const formatNote = notes.find((note) => note.getAttribute('type') === 'format');
    const formatNoteValue = formatNote?.textContent?.trim() ?? '';
    if (isSourceFormat(formatNoteValue)) result.format = formatNoteValue;
  } else if (sourceDesc) {
    // Legacy free-text source in sourceDesc/p.
    result.sourceNote = childNS(sourceDesc, 'p')?.textContent?.trim() ?? '';
  }

  const msDesc = sourceDesc ? childNS(sourceDesc, 'msDesc') : null;
  const physDesc = msDesc ? childNS(msDesc, 'physDesc') : null;
  const objectDesc = physDesc ? childNS(physDesc, 'objectDesc') : null;
  const msDescFormat = objectDesc?.getAttribute('form') ?? '';
  if (isSourceFormat(msDescFormat)) result.format = msDescFormat;

  return result;
};

/**
 * TEI date attributes (@when/@notBefore/@notAfter) use W3C datatypes: years
 * must be zero-padded to 4 digits ("526" → "0526", "-52-03" → "-0052-03").
 * Values that aren't year-led dates are returned untouched.
 */
export const normalizeTeiDateValue = (value: string): string => {
  const match = value.trim().match(/^(-?)(\d{1,4})((?:-\d{2}){0,2})$/);
  if (!match) return value.trim();
  const [, sign, year, rest] = match;
  return `${sign}${year.padStart(4, '0')}${rest}`;
};

/**
 * TEI `@when` / `@notBefore` / `@notAfter` must be a W3C date literal. Return the
 * normalised value only when it qualifies; a human label like `乾隆47年` or
 * `唐` yields `''` so the caller can omit the attribute rather than emit an
 * invalid one.
 */
export const teiDateLiteral = (raw?: string | null): string => {
  const v = normalizeTeiDateValue((raw ?? '').trim());
  return /^-?\d{4}(-\d{2}){0,2}$/.test(v) ? v : '';
};

/** Unambiguous range separators: en/em dash, slash, or the word "to". */
const EDITION_RANGE_SEP = /^(.+?)\s*(?:–|—|\/|\bto\b)\s*(.+?)$/i;
/** Bare "YYYY-YYYY" — a hyphen only splits when both sides are plain years. */
const EDITION_RANGE_HYPHEN = /^(\d{3,4})\s*-\s*(\d{3,4})$/;

/**
 * Derive W3C-literal attributes for `imprint/date` from a free-text "year of
 * edition" field. A range ("1924–1934", "1924-1934", "1924/1934", "1924 to
 * 1934") yields `from`/`to` — the span an edition was printed over — a single
 * year yields `when`, and an unparseable label ("乾隆年間") yields nothing, so
 * the caller keeps the text as a human label without emitting an invalid date.
 * Endpoints are zero-padded to 4 digits like every other TEI date here.
 */
export const editionDateAttrs = (raw: string): { when?: string; from?: string; to?: string } => {
  const text = (raw ?? '').trim();
  if (!text) return {};

  const hyphen = text.match(EDITION_RANGE_HYPHEN);
  const parts = hyphen ?? text.match(EDITION_RANGE_SEP);
  if (parts) {
    const from = teiDateLiteral(parts[1]);
    const to = teiDateLiteral(parts[2]);
    if (from || to) return { from: from || undefined, to: to || undefined };
    return {};
  }

  const when = teiDateLiteral(text);
  return when ? { when } : {};
};

/**
 * Human-readable "year of edition" from an `imprint/date` element. Prefer the
 * element text the editor wrote; fall back to reconstructing it from the
 * attributes so importer output (`<date from="1924" to="1934"/>`) still reads
 * back cleanly. `@from`/`@to` and the legacy `@notBefore`/`@notAfter` are both
 * accepted for the range.
 */
const readEditionDate = (dateEl: Element): string => {
  const text = dateEl.textContent?.trim();
  if (text) return text;
  const when = dateEl.getAttribute('when')?.trim();
  if (when) return when;
  const from = (dateEl.getAttribute('from') ?? dateEl.getAttribute('notBefore'))?.trim();
  const to = (dateEl.getAttribute('to') ?? dateEl.getAttribute('notAfter'))?.trim();
  if (from && to) return `${from}–${to}`;
  return from || to || '';
};

const workDateLabel = (date: SourceWorkDate): string => {
  if (date.when?.trim()) return date.when.trim();
  const notBefore = date.notBefore?.trim() ?? '';
  const notAfter = date.notAfter?.trim() ?? '';
  if (notBefore && notAfter) return `${notBefore}–${notAfter}`;
  if (notBefore) return `after ${notBefore}`;
  if (notAfter) return `before ${notAfter}`;
  return '';
};

const hasWorkDate = (date: SourceWorkDate): boolean => Boolean(workDateLabel(date));

const ensureChild = (parent: Element, localName: string): Element => {
  const existing = childNS(parent, localName);
  if (existing) return existing;
  const el = parent.ownerDocument!.createElementNS(TEI_NS, localName);
  parent.appendChild(el);
  return el;
};

/** teiHeader child order per TEI P5 content model. */
const HEADER_CHILD_ORDER = ['fileDesc', 'encodingDesc', 'profileDesc', 'xenoData', 'revisionDesc'];

const ensureHeaderChild = (header: Element, localName: string): Element => {
  const existing = childNS(header, localName);
  if (existing) return existing;
  const el = header.ownerDocument!.createElementNS(TEI_NS, localName);
  const selfIndex = HEADER_CHILD_ORDER.indexOf(localName);
  let before: Element | null = null;
  for (const child of Array.from(header.children)) {
    const index = HEADER_CHILD_ORDER.indexOf(child.localName);
    if (index > selfIndex) {
      before = child;
      break;
    }
  }
  header.insertBefore(el, before);
  return el;
};

const makeAuthorElement = (doc: Document, author: SourceAuthor): Element => {
  const el = doc.createElementNS(TEI_NS, 'author');
  el.textContent = author.name;
  if (author.ref?.trim()) el.setAttribute('ref', author.ref.trim());
  else if (author.key?.trim()) el.setAttribute('key', author.key.trim());
  return el;
};

const makeElement = (doc: Document, localName: string, text?: string): Element => {
  const el = doc.createElementNS(TEI_NS, localName);
  if (text !== undefined) el.textContent = text;
  return el;
};

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Set `text` only if it differs, so that markup inside an unchanged element survives. */
const setText = (el: Element, text: string) => {
  if ((el.textContent ?? '').trim() !== text.trim()) el.textContent = text;
};

/** Update @ref/@key when the authority link changed; otherwise leave both as they are. */
const setLink = (el: Element, next: SourceAuthor, previous: Partial<SourceAuthor>) => {
  if (next.ref === previous.ref && next.key === previous.key) return;
  el.removeAttribute('ref');
  el.removeAttribute('key');
  if (next.ref?.trim()) el.setAttribute('ref', next.ref.trim());
  else if (next.key?.trim()) el.setAttribute('key', next.key.trim());
};

const linkOf = (data: SourceDescription): SourceAuthor => ({
  name: data.title,
  ref: data.titleRef,
  key: data.titleKey,
});

/** Make the authors of `parent` match `authors`, reusing the elements (and so their ids, roles
 * and inner markup) of those that are still there. */
const applyAuthors = (parent: Element, authors: SourceAuthor[], after: Element | null) => {
  const doc = parent.ownerDocument!;
  const unmatched = childrenNS(parent, 'author')
    .map((el) => ({ el, author: readAuthor(el) }))
    .filter(({ author }) => author.name);
  const anchor = unmatched.length
    ? unmatched[unmatched.length - 1]!.el.nextSibling
    : (after?.nextSibling ?? null);

  const elements = authors.map((author) => {
    let index = unmatched.findIndex((item) => item.author.name === author.name.trim());
    if (index === -1) {
      index = unmatched.findIndex(
        ({ author: old }) =>
          Boolean(author.ref && author.ref === old.ref) ||
          Boolean(author.key && author.key === old.key),
      );
    }
    if (index === -1) return makeAuthorElement(doc, author);
    const [match] = unmatched.splice(index, 1);
    setText(match!.el, author.name);
    setLink(match!.el, author, match!.author);
    return match!.el;
  });

  for (const { el } of unmatched) parent.removeChild(el);
  const before = anchor && anchor.parentNode === parent ? anchor : null;
  for (const el of elements) parent.insertBefore(el, before);
};

const applyTitleStmt = (fileDesc: Element, data: SourceDescription, current: SourceDescription) => {
  const titleChanged = !same(linkOf(data), linkOf(current));
  const authorsChanged = !same(data.authors, current.authors);
  if (!titleChanged && !authorsChanged) return;

  const doc = fileDesc.ownerDocument!;
  const titleStmt = ensureChild(fileDesc, 'titleStmt');
  let title = childNS(titleStmt, 'title');
  if (!title) {
    title = makeElement(doc, 'title');
    titleStmt.insertBefore(title, titleStmt.firstChild);
  }
  if (titleChanged) {
    setText(title, data.title);
    setLink(title, linkOf(data), linkOf(current));
  }
  if (authorsChanged) applyAuthors(titleStmt, data.authors, title);
};

const applyCreationDate = (header: Element, date: SourceWorkDate) => {
  const doc = header.ownerDocument!;
  const existingProfileDesc = childNS(header, 'profileDesc');

  if (!hasWorkDate(date)) {
    const creation = existingProfileDesc ? childNS(existingProfileDesc, 'creation') : null;
    if (creation) {
      const dateEl = childNS(creation, 'date');
      if (dateEl) creation.removeChild(dateEl);
      if (creation.children.length === 0 && !creation.textContent?.trim()) {
        existingProfileDesc!.removeChild(creation);
      }
      if (existingProfileDesc!.children.length === 0) {
        header.removeChild(existingProfileDesc!);
      }
    }
    return;
  }

  const profileDesc = ensureHeaderChild(header, 'profileDesc');
  // creation must precede langUsage in profileDesc.
  let creation = childNS(profileDesc, 'creation');
  if (!creation) {
    creation = doc.createElementNS(TEI_NS, 'creation');
    profileDesc.insertBefore(creation, profileDesc.firstChild);
  }
  const dateEl = ensureChild(creation, 'date');
  dateEl.removeAttribute('when');
  dateEl.removeAttribute('notBefore');
  dateEl.removeAttribute('notAfter');
  const whenLit = teiDateLiteral(date.when);
  if (whenLit) {
    dateEl.setAttribute('when', whenLit);
  } else {
    const nbLit = teiDateLiteral(date.notBefore);
    const naLit = teiDateLiteral(date.notAfter);
    if (nbLit) dateEl.setAttribute('notBefore', nbLit);
    if (naLit) dateEl.setAttribute('notAfter', naLit);
  }
  dateEl.textContent = workDateLabel(date);
};

const hasBiblContent = (data: SourceDescription, useMsDescFormat: boolean): boolean =>
  Boolean(
    data.title.trim() ||
    data.authors.length > 0 ||
    data.edition.trim() ||
    data.editionDate.trim() ||
    data.sourceNote.trim() ||
    (!useMsDescFormat && data.format),
  );

/**
 * Manages sourceDesc/msDesc/physDesc/objectDesc/@form - the proper TEI home
 * for a physical-carrier fact, valid only under schemas that define msDesc
 * (currently just TEI All - see the doc comment above SourceDescription).
 * msDesc lives alongside biblStruct as an ordinary repeatable sourceDesc
 * child, not nested inside it. Only removes the wrapper elements this
 * function itself would have created, and only when they'd otherwise be
 * left completely empty - never touches msDesc content authored elsewhere
 * (msContents, history, a real msIdentifier, etc).
 */
const applyMsDescFormat = (sourceDesc: Element, format: SourceFormat | undefined) => {
  const doc = sourceDesc.ownerDocument!;
  const msDesc = childNS(sourceDesc, 'msDesc');

  if (!format) {
    if (!msDesc) return;
    const physDesc = childNS(msDesc, 'physDesc');
    const objectDesc = physDesc ? childNS(physDesc, 'objectDesc') : null;
    if (objectDesc) {
      objectDesc.removeAttribute('form');
      if (objectDesc.children.length === 0 && !objectDesc.getAttributeNames().length) {
        physDesc!.removeChild(objectDesc);
      }
    }
    if (physDesc && physDesc.children.length === 0) msDesc!.removeChild(physDesc);
    const msIdentifier = childNS(msDesc!, 'msIdentifier');
    const msDescOtherwiseEmpty =
      msDesc!.children.length === (msIdentifier ? 1 : 0) &&
      (!msIdentifier || msIdentifier.children.length === 0);
    if (msDescOtherwiseEmpty) sourceDesc.removeChild(msDesc!);
    return;
  }

  const resolvedMsDesc = msDesc ?? doc.createElementNS(TEI_NS, 'msDesc');
  if (!msDesc) sourceDesc.appendChild(resolvedMsDesc);

  // msIdentifier is msDesc's mandatory first child; every one of its own
  // children is optional, so an empty placeholder is schema-valid RNG
  // (TEI's own Schematron guideline wants a real repository/location here,
  // but this app's validator only checks RelaxNG, not Schematron).
  if (!childNS(resolvedMsDesc, 'msIdentifier')) {
    const msIdentifier = doc.createElementNS(TEI_NS, 'msIdentifier');
    resolvedMsDesc.insertBefore(msIdentifier, resolvedMsDesc.firstChild);
  }

  const physDesc = ensureChild(resolvedMsDesc, 'physDesc');
  const objectDesc = ensureChild(physDesc, 'objectDesc');
  objectDesc.setAttribute('form', format);
};

/** Whether sourceDesc already has a msDesc/physDesc/objectDesc/@form entry -
 * the safe default for callers that round-trip a SourceDescription without
 * knowing the active schema (e.g. the post-import entity-linking pass):
 * preserve whatever storage a document already uses rather than silently
 * migrating (and destroying) it. */
const hasExistingMsDescFormat = (sourceDesc: Element): boolean => {
  const msDesc = childNS(sourceDesc, 'msDesc');
  const physDesc = msDesc ? childNS(msDesc, 'physDesc') : null;
  const objectDesc = physDesc ? childNS(physDesc, 'objectDesc') : null;
  return Boolean(objectDesc?.hasAttribute('form'));
};

/** biblStruct and p cannot coexist in sourceDesc, so each paragraph moves, contents and
 * attributes, into a note. The first one is the transcription source. */
const moveParagraphsToNotes = (sourceDesc: Element, biblStruct: Element) => {
  for (const paragraph of childrenNS(sourceDesc, 'p')) {
    if (paragraph.childNodes.length > 0 || paragraph.attributes.length > 0) {
      const note = makeElement(sourceDesc.ownerDocument!, 'note');
      for (const attr of Array.from(paragraph.attributes)) {
        note.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
      }
      while (paragraph.firstChild) note.appendChild(paragraph.firstChild);
      biblStruct.appendChild(note);
    }
    sourceDesc.removeChild(paragraph);
  }
};

/** Set, create or (for an empty value) remove the note that matches `isWanted`. */
const applyNote = (
  biblStruct: Element,
  value: string,
  isWanted: (note: Element) => boolean,
  type?: string,
) => {
  const note = childrenNS(biblStruct, 'note').find(isWanted);
  if (!value) {
    if (note) biblStruct.removeChild(note);
    return;
  }
  if (note) {
    setText(note, value);
    return;
  }
  const created = makeElement(biblStruct.ownerDocument!, 'note', value);
  if (type) created.setAttribute('type', type);
  biblStruct.appendChild(created);
};

const isFormatNote = (note: Element) => note.getAttribute('type') === 'format';

/** Whether a biblStruct holds nothing beyond the empty shell this panel creates. */
const isEmptyBiblStruct = (biblStruct: Element): boolean =>
  Array.from(biblStruct.getElementsByTagName('*')).every(
    (el) =>
      ['monogr', 'title', 'imprint', 'date'].includes(el.localName) && el.attributes.length === 0,
  ) && !(biblStruct.textContent ?? '').trim();

const applySourceDesc = (
  fileDesc: Element,
  data: SourceDescription,
  current: SourceDescription,
  useMsDescFormat: boolean | undefined,
) => {
  const sourceDesc = ensureChild(fileDesc, 'sourceDesc');
  const doc = fileDesc.ownerDocument!;
  const useMsDesc = useMsDescFormat ?? hasExistingMsDescFormat(sourceDesc);

  if (data.format !== current.format) {
    applyMsDescFormat(sourceDesc, useMsDesc ? data.format : undefined);
  }

  let biblStruct = childNS(sourceDesc, 'biblStruct');
  if (!biblStruct) {
    if (!hasBiblContent(data, useMsDesc)) {
      // sourceDesc cannot be empty — keep a valid empty <p/>.
      if (sourceDesc.children.length === 0) sourceDesc.appendChild(makeElement(doc, 'p'));
      return;
    }
    biblStruct = makeElement(doc, 'biblStruct');
    sourceDesc.insertBefore(biblStruct, sourceDesc.firstChild);
    moveParagraphsToNotes(sourceDesc, biblStruct);
    // Everything is new to a new biblStruct, apart from what just moved into it.
    current = { ...emptySourceDescription(), sourceNote: current.sourceNote };
  }

  let monogr = childNS(biblStruct, 'monogr');
  const isNewMonogr = !monogr;
  if (!monogr) {
    monogr = makeElement(doc, 'monogr');
    const analytic = childNS(biblStruct, 'analytic');
    biblStruct.insertBefore(monogr, analytic ? analytic.nextSibling : biblStruct.firstChild);
  }

  // monogr mirrors titleStmt, but may describe the source differently (the title of the printed
  // book, its own authors). Only a copy that still matches follows the edit.
  const names = (authors: SourceAuthor[]) => authors.map((author) => author.name);
  const monogrAuthors = names(readAuthors(monogr));
  const authorsMirrored = monogrAuthors.length === 0 || same(monogrAuthors, names(current.authors));
  if (isNewMonogr || (!same(data.authors, current.authors) && authorsMirrored)) {
    applyAuthors(monogr, data.authors, null);
  }

  let title = childNS(monogr, 'title');
  if (!title) {
    title = makeElement(doc, 'title');
    const authors = childrenNS(monogr, 'author');
    monogr.insertBefore(
      title,
      authors.length ? authors[authors.length - 1]!.nextSibling : monogr.firstChild,
    );
    setText(title, data.title.trim());
    setLink(title, linkOf(data), {});
  } else if (
    !same(linkOf(data), linkOf(current)) &&
    ['', current.title].includes(title.textContent?.trim() ?? '')
  ) {
    setText(title, data.title.trim());
    setLink(title, linkOf(data), linkOf(current));
  }

  // imprint is required inside monogr; an empty <date/> keeps it valid.
  let imprint = childNS(monogr, 'imprint');
  if (!imprint) {
    imprint = makeElement(doc, 'imprint');
    imprint.appendChild(makeElement(doc, 'date'));
    monogr.appendChild(imprint);
  }

  if (data.edition.trim() !== current.edition) {
    let edition = childNS(monogr, 'edition');
    if (!data.edition.trim()) {
      if (edition) monogr.removeChild(edition);
    } else {
      if (!edition) {
        edition = makeElement(doc, 'edition');
        monogr.insertBefore(edition, imprint);
      }
      setText(edition, data.edition.trim());
    }
  }

  const editionYear = data.editionDate.trim();
  if (editionYear !== current.editionDate) {
    const date = ensureChild(imprint, 'date');
    for (const name of ['when', 'from', 'to', 'notBefore', 'notAfter']) date.removeAttribute(name);
    for (const [name, value] of Object.entries(editionDateAttrs(editionYear))) {
      if (value) date.setAttribute(name, value);
    }
    date.textContent = editionYear;
  }

  if (data.sourceNote.trim() !== current.sourceNote) {
    applyNote(biblStruct, data.sourceNote.trim(), (note) => !isFormatNote(note));
  }
  if (!useMsDesc && (data.format !== current.format || !childNS(sourceDesc, 'msDesc'))) {
    const stored = childrenNS(biblStruct, 'note').find(isFormatNote)?.textContent?.trim();
    if (data.format && data.format !== stored) {
      applyNote(biblStruct, data.format, isFormatNote, 'format');
    } else if (!data.format && current.format) {
      applyNote(biblStruct, '', isFormatNote);
    }
  } else if (useMsDesc && data.format !== current.format) {
    applyNote(biblStruct, '', isFormatNote);
  }

  if (!hasBiblContent(data, useMsDesc) && isEmptyBiblStruct(biblStruct)) {
    sourceDesc.removeChild(biblStruct);
    if (sourceDesc.children.length === 0) sourceDesc.appendChild(makeElement(doc, 'p'));
  }
};

/**
 * @param useMsDescFormat Whether the active schema defines msDesc (only
 * "TEI All" does - see the doc comment above SourceDescription) - decides
 * where `data.format` is written. Reading isn't gated the same way (it
 * checks both locations) so this only affects writes. Omit it to preserve
 * whichever storage the document already uses (see hasExistingMsDescFormat)
 * - the safe choice for callers that round-trip a SourceDescription without
 * knowing the active schema.
 */
export const applySourceDescription = (
  header: Element,
  data: SourceDescription,
  useMsDescFormat?: boolean,
) => {
  // Only what differs from the file is written: the panel models a small part of the header, and
  // everything else in it has to survive.
  const current = readSourceDescription(header);
  const sameDate = same(data.workDate, current.workDate);
  if (same({ ...data, workDate: {} }, { ...current, workDate: {} }) && sameDate) return;

  const fileDesc = ensureHeaderChild(header, 'fileDesc');
  applyTitleStmt(fileDesc, data, current);
  applySourceDesc(fileDesc, data, current, useMsDescFormat);
  if (!sameDate) applyCreationDate(header, data.workDate);
};

export const readSourceDescriptionFromXml = (xml: string): SourceDescription => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return emptySourceDescription();
  const header = findTeiHeader(doc);
  if (!header) return emptySourceDescription();
  return readSourceDescription(header);
};

export const applySourceDescriptionToXml = (
  xml: string,
  data: SourceDescription,
  useMsDescFormat?: boolean,
): string => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return xml;
  const header = findTeiHeader(doc);
  if (!header) return xml;
  const before = new XMLSerializer().serializeToString(doc);
  applySourceDescription(header, data, useMsDescFormat);
  const after = new XMLSerializer().serializeToString(doc);
  return after === before ? xml : after;
};
