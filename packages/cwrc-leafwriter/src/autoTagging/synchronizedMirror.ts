import type { EntityStore } from './entityStore';
import type { SqlitePanelSummaryLike } from './sqliteSummary';

const CHECKPOINT_FILE = 'central-sync-checkpoint.json';
const CENTRAL_MAPPING_TYPE = 'grognard-central';

export interface SyncPairCheckpoint {
  centralId: string;
  pedbHash: string;
  centralHash: string;
}

export interface SynchronizedMirrorCheckpoint {
  version: 1;
  centralDatabaseId: string | null;
  pairs: Record<string, SyncPairCheckpoint>;
}

export interface SynchronizedMirrorConflict {
  pedbId: string;
  centralId: string;
  reason: 'both-sides-changed';
}

export interface SynchronizedMirrorResult {
  centralChanged: boolean;
  projectChanged: boolean;
  checkpointChanged: boolean;
  uploadedProjectChanges: number;
  downloadedCentralChanges: number;
  conflicts: SynchronizedMirrorConflict[];
  unavailable: boolean;
}

const emptyCheckpoint = (): SynchronizedMirrorCheckpoint => ({
  version: 1,
  centralDatabaseId: null,
  pairs: {},
});

/** Remove local ids, concordance ids, and volatile timestamps before hashing content. */
function normalizedEntityXml(item: Element): string {
  const clone = item.cloneNode(true) as Element;
  const walker = clone.ownerDocument!.createTreeWalker(clone, 1);
  const elements: Element[] = [clone];
  let current: Node | null = walker.nextNode();
  while (current) {
    elements.push(current as Element);
    current = walker.nextNode();
  }
  for (const element of elements) {
    for (const attribute of Array.from(element.attributes)) {
      if (
        attribute.name === 'xml:id' ||
        attribute.localName === 'id' ||
        (element === clone && attribute.name === 'id')
      ) {
        element.removeAttributeNode(attribute);
      }
    }
    for (const child of Array.from(element.children)) {
      if (child.localName === 'idno' && child.getAttribute('type') === CENTRAL_MAPPING_TYPE) {
        child.remove();
      } else if (child.localName === 'note' && child.getAttribute('type') === 'grognard-changed') {
        child.remove();
      }
    }
  }
  return new XMLSerializer().serializeToString(clone);
}

function hash(value: string): string {
  // Small deterministic hash; this is a change detector, not a security hash.
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(16).padStart(8, '0');
}

export function entityContentHash(item: Element): string {
  return hash(normalizedEntityXml(item));
}

async function readCheckpoint(store: EntityStore): Promise<SynchronizedMirrorCheckpoint> {
  const raw = await store.readProjectGrognardFile(CHECKPOINT_FILE);
  if (!raw) return emptyCheckpoint();
  try {
    const parsed = JSON.parse(raw) as SynchronizedMirrorCheckpoint;
    if (parsed.version !== 1 || !parsed.pairs || typeof parsed.pairs !== 'object') {
      return emptyCheckpoint();
    }
    return parsed;
  } catch {
    return emptyCheckpoint();
  }
}

async function writeCheckpoint(
  store: EntityStore,
  checkpoint: SynchronizedMirrorCheckpoint,
): Promise<void> {
  await store.writeProjectGrognardFile(CHECKPOINT_FILE, `${JSON.stringify(checkpoint, null, 2)}\n`);
}

/** Source entity ids listed in a `bulk-import-proposals.jsonl` file (unparseable rows are ignored). */
export function proposalSourceIds(jsonl: string): Set<string> {
  const ids = new Set<string>();
  for (const row of jsonl.split(/\r?\n/)) {
    if (!row.trim()) continue;
    try {
      const sourceId = (JSON.parse(row) as { sourceId?: unknown }).sourceId;
      if (typeof sourceId === 'string' && sourceId) ids.add(sourceId);
    } catch {
      // skip a malformed row
    }
  }
  return ids;
}

export interface CountUnlinkedOptions {
  /**
   * When given, a mapping whose central entity is missing from this store
   * (the central database was rebuilt, or the entity was merged away) counts
   * as unlinked — the catch-up job re-links those, so they must be counted.
   */
  centralStore?: Pick<EntityStore, 'sqliteEntityIds'>;
  /**
   * Entities already waiting in the proposals list (ambiguous authority
   * matches). Catch-up cannot resolve these without a human, so they are not
   * counted — otherwise the catch-up prompt would reappear on every launch.
   */
  proposalSourceIds?: ReadonlySet<string>;
}

/**
 * How many PEDB entities still need linking for this user: no central mapping,
 * or (with `options.centralStore`) a mapping to an entity that no longer
 * exists, minus entities already parked as proposals.
 * Used to decide whether to ask before catch-up sync.
 */
export async function countUnlinkedPedbEntities(
  projectStore: EntityStore,
  userStableId: string,
  options: CountUnlinkedOptions = {},
): Promise<number> {
  if (!(await projectStore.hasSqliteDatabase())) return 0;
  const { centralStore, proposalSourceIds: parked } = options;
  if (!centralStore && !parked?.size) {
    const counted = await projectStore.sqliteCountUnlinked(userStableId);
    if (typeof counted === 'number') return counted;
  }
  const [ids, mappings] = await Promise.all([
    projectStore.sqliteEntityIds(),
    projectStore.sqliteListAllCentralMappings(userStableId),
  ]);
  if (!ids) return 0;
  let centralIds: Set<string> | null = null;
  if (centralStore) {
    try {
      const listed = await centralStore.sqliteEntityIds();
      if (listed) centralIds = new Set(listed);
    } catch {
      // Cannot verify central — fall back to "has a mapping".
    }
  }
  const mapped = new Map((mappings ?? []).map((row) => [row.projectEntityId, row.centralId]));
  let count = 0;
  for (const id of ids) {
    if (parked?.has(id)) continue;
    const centralId = mapped.get(id);
    if (centralId === undefined) count += 1;
    else if (centralIds && !centralIds.has(centralId)) count += 1;
  }
  return count;
}

/**
 * Authority ids on the project entity that central lacks, attached to central.
 * An id whose type central already holds with a different value is a genuine
 * conflict for curation, so it is left alone.
 */
async function attachProjectOnlyAuthorities(
  projectStore: EntityStore,
  centralStore: EntityStore,
  pedbId: string,
  centralId: string,
): Promise<boolean> {
  const [pedb, central] = (await Promise.all([
    projectStore.sqliteEntitySummary(pedbId),
    centralStore.sqliteEntitySummary(centralId),
  ])) as (SqlitePanelSummaryLike | null)[];
  if (!pedb || !central) return false;
  const centralAuthorities = central.authorities ?? [];
  let attached = false;
  for (const authority of pedb.authorities ?? []) {
    const sameType = centralAuthorities.filter(
      (own) => own.type.toLowerCase() === authority.type.toLowerCase(),
    );
    if (sameType.length > 0) continue;
    if (await centralStore.sqliteAttachAuthority(centralId, authority.type, authority.value)) {
      attached = true;
    }
  }
  return attached;
}

async function synchronizeMirroredProjectSqlite(
  projectStore: EntityStore,
  centralStore: EntityStore,
  userStableId: string,
): Promise<SynchronizedMirrorResult> {
  const result: SynchronizedMirrorResult = {
    centralChanged: false,
    projectChanged: false,
    checkpointChanged: false,
    uploadedProjectChanges: 0,
    downloadedCentralChanges: 0,
    conflicts: [],
    unavailable: false,
  };

  // Catch-up (promote/link/mint for unlinked PEDB rows) is an explicit
  // background job — this path only converges already-linked pairs.

  const checkpoint = await readCheckpoint(projectStore);
  const nextPairs: Record<string, SyncPairCheckpoint> = {};
  let pedbIds: string[];
  try {
    pedbIds = (await projectStore.sqliteEntityIds()) ?? [];
  } catch {
    result.unavailable = true;
    return result;
  }

  for (const pedbId of pedbIds) {
    const centralId = await projectStore.sqliteGetCentralId(pedbId, userStableId);
    if (!centralId) continue;

    const [pedbSummary, centralSummary] = await Promise.all([
      projectStore.sqliteEntitySummary(pedbId) as Promise<{ kind?: string } | null>,
      centralStore.sqliteEntitySummary(centralId) as Promise<{ kind?: string } | null>,
    ]);
    if (!pedbSummary?.kind || !centralSummary?.kind || pedbSummary.kind !== centralSummary.kind) {
      continue;
    }

    const pedbHash = await projectStore.sqliteEntityContentHash(pedbId);
    const centralHash = await centralStore.sqliteEntityContentHash(centralId);
    if (!pedbHash || !centralHash) continue;

    const prior = checkpoint.pairs[pedbId];
    let nextPedbHash = pedbHash;
    let nextCentralHash = centralHash;

    const copyToCentral = async () => {
      const changed = await centralStore.sqliteReplaceEntityContentFrom(
        projectStore.sqlitePath,
        pedbId,
        centralId,
      );
      if (changed) result.centralChanged = true;
      nextCentralHash = (await centralStore.sqliteEntityContentHash(centralId)) ?? centralHash;
    };
    const copyToProject = async () => {
      const changed = await projectStore.sqliteReplaceEntityContentFrom(
        centralStore.sqlitePath,
        centralId,
        pedbId,
      );
      if (changed) result.projectChanged = true;
      nextPedbHash = (await projectStore.sqliteEntityContentHash(pedbId)) ?? pedbHash;
    };

    if (prior && prior.centralId === centralId) {
      const pedbChanged = pedbHash !== prior.pedbHash;
      const centralChanged = centralHash !== prior.centralHash;
      if (pedbChanged && centralChanged && pedbHash !== centralHash) {
        result.conflicts.push({ pedbId, centralId, reason: 'both-sides-changed' });
        continue;
      }
      if (pedbChanged && !centralChanged) {
        await copyToCentral();
        result.uploadedProjectChanges += 1;
      } else if (!pedbChanged && centralChanged) {
        await copyToProject();
        result.downloadedCentralChanges += 1;
      }
    } else if (pedbHash !== centralHash) {
      // First time this pair is seen: central wins, but never at the cost of
      // authority ids only the project knows (e.g. the Wikidata id from an
      // import header) — carry those over first so the copy cannot strip them.
      if (await attachProjectOnlyAuthorities(projectStore, centralStore, pedbId, centralId)) {
        result.centralChanged = true;
        nextCentralHash = (await centralStore.sqliteEntityContentHash(centralId)) ?? centralHash;
      }
      await copyToProject();
      result.downloadedCentralChanges += 1;
    }

    nextPairs[pedbId] = {
      centralId,
      pedbHash: nextPedbHash,
      centralHash: nextCentralHash,
    };
  }

  const nextCheckpoint: SynchronizedMirrorCheckpoint = {
    version: 1,
    centralDatabaseId: (await centralStore.sqliteDatabaseId()) ?? null,
    pairs: nextPairs,
  };
  if (JSON.stringify(nextCheckpoint) !== JSON.stringify(checkpoint)) {
    await writeCheckpoint(projectStore, nextCheckpoint);
    result.checkpointChanged = true;
  }
  return result;
}

/**
 * Synchronize a project mirror against CEDB using the last checkpoint as the
 * common ancestor. CEDB wins only when PEDB is unchanged; an offline PEDB edit
 * is uploaded when CEDB is unchanged; simultaneous edits are reported.
 */
export async function synchronizeMirroredProject(
  projectStore: EntityStore,
  centralStore: EntityStore,
  userStableId: string,
): Promise<SynchronizedMirrorResult> {
  const useSqliteContent =
    (await projectStore.hasSqliteDatabase()) &&
    (await centralStore.hasSqliteDatabase()) &&
    typeof window !== 'undefined' &&
    Boolean(window.electronAPI?.entitySqliteReplaceEntityContent) &&
    Boolean(window.electronAPI?.entitySqliteEntityContentHash);

  if (useSqliteContent) {
    return synchronizeMirroredProjectSqlite(projectStore, centralStore, userStableId);
  }

  // No DOM promote/copy/saveEntities fallthrough — that path full-reimports
  // into live SQLite when a sibling .sqlite exists.
  return {
    centralChanged: false,
    projectChanged: false,
    checkpointChanged: false,
    uploadedProjectChanges: 0,
    downloadedCentralChanges: 0,
    conflicts: [],
    unavailable: true,
  };
}
