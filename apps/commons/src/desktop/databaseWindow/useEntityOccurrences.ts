import { useEffect, useState } from 'react';
import { contentSignature } from '../find/resultsFreshness';
import { yieldToUi } from './BackgroundJobBanner';
import {
  extractKeyValues,
  findEntityOccurrences,
  iterateEntityOccurrences,
  type EntityOccurrenceHit,
} from './entityOccurrences';
import type { OpenEntityOccurrenceDetail } from './entityOccurrenceJump';

/** One listed passage, plus the file it was found in. */
export interface OccurrenceRow extends EntityOccurrenceHit {
  filePath: string;
  relativePath: string;
  /** Position among this key's hits in the file, to find the passage again after an edit. */
  ordinal: number;
}

export type OccurrenceScanState =
  | { kind: 'no-project' }
  | { kind: 'no-key' }
  | { kind: 'scanning'; done: number; total: number }
  | { kind: 'ready'; rows: OccurrenceRow[] };

/** Wait this long after the selection settles, so arrowing through the list does not scan each row. */
const SELECTION_SETTLE_MS = 150;
/** Main-thread time per slice before yielding to the UI. */
const SLICE_MS = 8;
/** Results remembered per project, most recent first. */
const ROW_CACHE_LIMIT = 64;

interface IndexedFile {
  name: string;
  /** `mtime:size`, or null when the listing has no stats (always re-read). */
  stamp: string | null;
  keys: Set<string>;
}

interface ProjectIndex {
  rootPath: string;
  files: Map<string, IndexedFile>;
  rows: Map<string, { stamp: string; rows: OccurrenceRow[] }>;
  /** One refresh at a time; a second caller waits for it, then refreshes what is still stale. */
  refreshing: Promise<void> | null;
}

let projectIndex: ProjectIndex | null = null;

const indexFor = (rootPath: string): ProjectIndex => {
  if (projectIndex?.rootPath !== rootPath) {
    projectIndex = { rootPath, files: new Map(), rows: new Map(), refreshing: null };
  }
  return projectIndex;
};

const relativePathFor = (filePath: string, fileName: string, rootPath: string) =>
  filePath.startsWith(rootPath) ? filePath.slice(rootPath.length).replace(/^[/\\]/, '') : fileName;

const sliceTimer = () => {
  let sliceStart = performance.now();
  return async () => {
    if (performance.now() - sliceStart < SLICE_MS) return;
    await yieldToUi();
    sliceStart = performance.now();
  };
};

interface ListedFile {
  name: string;
  path: string;
  stamp: string | null;
}

const listFiles = async (rootPath: string): Promise<ListedFile[]> => {
  const api = window.electronAPI;
  if (api?.listProjectXmlFilesWithStats) {
    const files = await api.listProjectXmlFilesWithStats(rootPath);
    return files.map((file) => ({ ...file, stamp: `${file.mtimeMs}:${file.size}` }));
  }
  if (api?.listProjectXmlFiles) {
    const files = await api.listProjectXmlFiles(rootPath);
    return files.map((file) => ({ ...file, stamp: null }));
  }
  return [];
};

/**
 * Bring the key index up to date: files that are new or whose stamp changed are
 * read and their `key` values collected. The first refresh in a project reads
 * every file; later ones read only what changed on disk.
 */
const refreshIndex = async (
  index: ProjectIndex,
  isCancelled: () => boolean,
  onProgress: (done: number, total: number) => void,
): Promise<void> => {
  while (index.refreshing) await index.refreshing;
  let finish = () => {};
  index.refreshing = new Promise<void>((resolve) => {
    finish = resolve;
  });
  try {
    const listed = await listFiles(index.rootPath);
    const present = new Set(listed.map((file) => file.path));
    for (const path of index.files.keys()) {
      if (!present.has(path)) index.files.delete(path);
    }
    const stale = listed.filter((file) => {
      const known = index.files.get(file.path);
      return !known || known.stamp === null || known.stamp !== file.stamp;
    });
    const readFile = window.electronAPI?.readFile;
    if (stale.length === 0 || !readFile) return;
    const pause = sliceTimer();
    for (let n = 0; n < stale.length; n += 1) {
      if (isCancelled()) return;
      if (n % 10 === 0) onProgress(n, stale.length);
      await pause();
      const file = stale[n]!;
      try {
        const xml = await readFile(file.path);
        index.files.set(file.path, {
          name: file.name,
          stamp: file.stamp,
          keys: extractKeyValues(xml),
        });
      } catch {
        index.files.delete(file.path);
      }
    }
  } finally {
    index.refreshing = null;
    finish();
  }
};

const scanKey = async (
  index: ProjectIndex,
  projectKey: string,
  isCancelled: () => boolean,
): Promise<OccurrenceRow[] | null> => {
  const candidates = [...index.files.entries()]
    .filter(([, file]) => file.keys.has(projectKey))
    .sort(([a], [b]) => a.localeCompare(b));
  const stamp = candidates
    .map(([path, file]) => `${path}\0${file.stamp ?? Math.random()}`)
    .join('\n');
  const cached = index.rows.get(projectKey);
  if (cached?.stamp === stamp) {
    index.rows.delete(projectKey);
    index.rows.set(projectKey, cached);
    return cached.rows;
  }

  const readFile = window.electronAPI?.readFile;
  if (!readFile) return [];
  const rows: OccurrenceRow[] = [];
  const pause = sliceTimer();
  for (const [path, file] of candidates) {
    if (isCancelled()) return null;
    await pause();
    try {
      const xml = await readFile(path);
      const relativePath = relativePathFor(path, file.name, index.rootPath);
      let ordinal = 0;
      for (const hit of iterateEntityOccurrences(xml, projectKey)) {
        rows.push({ ...hit, filePath: path, relativePath, ordinal });
        ordinal += 1;
        // A file with thousands of passages is scanned across several frames.
        await pause();
        if (isCancelled()) return null;
      }
    } catch {
      // A file removed since the index refresh.
    }
  }
  if (isCancelled()) return null;
  index.rows.set(projectKey, { stamp, rows });
  while (index.rows.size > ROW_CACHE_LIMIT) {
    const oldest = index.rows.keys().next().value;
    if (oldest === undefined) break;
    index.rows.delete(oldest);
  }
  return rows;
};

/**
 * Passages in the open project whose `key` attribute is this entity's project key.
 * Mount it only where the list is shown: it scans on each settled selection.
 */
export const useEntityOccurrences = (
  rootPath: string | null | undefined,
  projectKey: string | null | undefined,
): OccurrenceScanState => {
  const [state, setState] = useState<{ forKey: string; scan: OccurrenceScanState } | null>(null);

  useEffect(() => {
    if (!projectKey || !rootPath) return;
    const forKey = `${rootPath}\0${projectKey}`;
    let cancelled = false;
    const isCancelled = () => cancelled;
    const timer = window.setTimeout(() => {
      void (async () => {
        const index = indexFor(rootPath);
        try {
          await refreshIndex(index, isCancelled, (done, total) => {
            if (!cancelled) setState({ forKey, scan: { kind: 'scanning', done, total } });
          });
          if (cancelled) return;
          const rows = await scanKey(index, projectKey, isCancelled);
          if (rows && !cancelled) setState({ forKey, scan: { kind: 'ready', rows } });
        } catch {
          if (!cancelled) setState({ forKey, scan: { kind: 'ready', rows: [] } });
        }
      })();
    }, SELECTION_SETTLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [projectKey, rootPath]);

  if (!projectKey) return { kind: 'no-key' };
  if (!rootPath) return { kind: 'no-project' };
  const forKey = `${rootPath}\0${projectKey}`;
  if (state?.forKey === forKey) return state.scan;
  // Until the new scan reports, show the remembered rows if there are any.
  const remembered =
    projectIndex?.rootPath === rootPath ? projectIndex.rows.get(projectKey) : undefined;
  if (remembered) return { kind: 'ready', rows: remembered.rows };
  return { kind: 'scanning', done: 0, total: 0 };
};

/**
 * Jump details for a row, measured against the file as it is now on disk. If the
 * file changed since the scan, the same passage is found again by its position
 * among the key's hits, falling back to the nearest hit.
 */
export const resolveOccurrenceJump = async (
  row: OccurrenceRow,
  projectKey: string,
): Promise<OpenEntityOccurrenceDetail | null> => {
  const readFile = window.electronAPI?.readFile;
  if (!readFile) return null;
  let xml: string;
  try {
    xml = await readFile(row.filePath);
  } catch {
    return null;
  }
  const hits = findEntityOccurrences(xml, projectKey);
  if (hits.length === 0) return null;
  const same = hits[row.ordinal];
  const hit =
    same && same.query === row.query
      ? same
      : hits.reduce((best, next) =>
          Math.abs(next.start - row.start) < Math.abs(best.start - row.start) ? next : best,
        );
  return {
    column: hit.column,
    contentForJump: xml,
    end: hit.end,
    filePath: row.filePath,
    line: hit.line,
    matchIndexInFile: hit.matchIndexInFile,
    query: hit.query,
    searchedSignature: contentSignature(xml),
    start: hit.start,
  };
};
