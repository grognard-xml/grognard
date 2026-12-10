import { loadTrace } from '../../utilities/loadTrace';
import Writer from '../Writer';
import CWRC2XML from './cwrc2xml';
import XML2CWRC from './xml2cwrc';

/**
 * @class Converter
 * @param {Writer} writer
 */
class Converter {
  readonly writer: Writer;
  readonly xml2cwrc: XML2CWRC;
  readonly cwrc2xml: CWRC2XML;

  constructor(writer: Writer) {
    this.writer = writer;

    this.xml2cwrc = new XML2CWRC(writer);
    this.cwrc2xml = new CWRC2XML(writer);
  }

  processDocument(doc: XMLDocument) {
    return this.xml2cwrc.processDocument(doc);
  }

  buildEditorString(node: Element, includeComments?: boolean) {
    return this.xml2cwrc.buildEditorString(node, includeComments);
  }

  getDocumentContent(includeRDF = false) {
    return this.cwrc2xml.getDocumentContent(includeRDF);
  }

  buildXMLString(node: Element | DocumentFragment, identifyEntities = false) {
    return this.cwrc2xml.buildXMLString(node, identifyEntities);
  }

  // convenience methods

  async loadDocumentURL(docUrl: string) {
    this.writer.currentDocId = docUrl;
    this.writer.event('loadingDocument').publish();

    const response = await fetch(docUrl);

    if (!response.ok) {
      this.writer.currentDocId = null;
      this.writer.dialogManager.show('message', {
        title: 'Error',
        //TODO - Need better error message here
        msg: `An error occurred and ${docUrl} was not loaded.`,
        type: 'error',
      });
      this.writer.event('documentLoaded').publish(false, null);
      return;
    }

    const data = await response.text();

    const doc = new DOMParser().parseFromString(data, 'text/xml');
    const parsererror = doc.querySelector('parsererror');
    if (parsererror) {
      this.writer.currentDocId = null;
      this.writer.dialogManager.show('message', {
        title: 'Error',
        //TODO - Need better error message
        msg: `An error occurred and ${docUrl} was not loaded.`,
        type: 'error',
      });
      this.writer.event('documentLoaded').publish(false, null);
      return;
    }

    this.processDocument(doc);
  }

  loadDocumentXML(docXml: XMLDocument | string) {
    let xml: XMLDocument | Document | null;

    // Keep a trace the desktop tab switch already started.
    loadTrace.begin(this.writer.overmindState?.document?.url ?? 'loadDocumentXML', {
      keepActive: true,
    });
    this.writer.event('loadingDocument').publish();

    if (typeof docXml === 'string') {
      xml = this.writer.utilities.stringToXML(docXml);
      if (!xml) {
        this.writer.event('documentLoaded').publish(false, null);
        this.writer.dialogManager.show('message', {
          title: 'Error',
          msg: 'The document you are trying to upload is not well-formed. Check that it has the xml extension and that it follows <a href="https://wwthis.writer.w3resource.com/xml/well-formed.php" target="_blank" rel="noopener noreferrer">proper xml grammar</a>.',
          type: 'error',
        });
        return false;
      }
    } else {
      xml = docXml;
    }
    loadTrace.mark('parse XML string');

    this.processDocument(xml);
  }

  async getDocument(asString: true, callback?: (docString: string) => void): Promise<string | null>;
  async getDocument(
    asString: false,
    callback?: (doc: Document | null) => void,
  ): Promise<Document | null>;
  async getDocument(
    asString: boolean,
    // The overloads above give callers the precise per-mode type; this implementation
    // signature just needs to be broad enough to satisfy both.
    callback?: (result: any) => void,
  ): Promise<string | Document | null> {
    const docString = await this.getDocumentContent(true);
    if (!docString) return null;

    if (asString === true) {
      if (callback) callback.call(this, docString);
      return docString;
    }

    let doc = null;
    try {
      const parser = new DOMParser();
      doc = parser.parseFromString(docString, 'application/xml');
    } catch (error) {
      this.writer.dialogManager.show('message', {
        title: 'Error',
        msg: `There was an error getting the document:${error}`,
        type: 'error',
      });
    }

    if (callback) callback.call(this, doc);

    return doc;
  }

  setDocument(document: XMLDocument | string) {
    if (typeof document === 'string' && document.startsWith('https')) {
      this.loadDocumentURL(document);
    } else {
      this.loadDocumentXML(document);
    }
  }
}

export default Converter;
