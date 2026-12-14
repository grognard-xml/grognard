import fs from 'fs/promises';
import path from 'path';
import {
  parseConnectionRef,
  resolveConnectionRef,
  type EntityDbConnectionRef,
} from '../entityDbConnectionRef';
import { entityDbConnectionKey, type EntityDbConnectionInput } from './openBackend';
import {
  exportEntitiesXml,
  importEntitiesXml,
  backfillDecisionTargetsFromXml,
  computeEntityContentHash,
  replaceEntityContentBetween,
  type XmlImportReport,
} from './xmlCodec';
import {
  EntitySqliteRepository,
  type SqliteEntityKind,
  type SqliteEntityCandidateRecord,
  type SqliteEntityLookupResult,
  type SqliteEntityPanelSummary,
  type SqliteDuplicateGroup,
  type PlaceLookup,
  type AddNameInput,
  type UpdateNamesByTextInput,
  type SetUserEntityDateInput,
  type SetUserWorkDateInput,
  type SetWorkTypeInput,
  type AddLabeledValueInput,
  type AddOfficeValueInput,
  type NobleTitleMutationInput,
  type SetUserWorkAuthorsInput,
  type AuthorityRefInput,
  type SqliteConcordanceAssociation,
  type SqliteConcordanceImportResult,
  type DecisionTargetBackfillReport,
  type CreatePopulatedEntityInput,
  type SqliteMergeResult,
  type AuthorityBackfillPatch,
  type AuthorityBackfillPatchResult,
  type XmlExtractedRefreshInput,
  type XmlExtractedRefreshResult,
  type SqliteEntityNote,
  type SqliteEntityRelation,
  type SqliteValueStatus,
  type AutoCleanPreviewAction,
} from './repository';
import type {
  OriginGroupRequest,
  OriginGroupResponse,
  PlaceChoice,
} from '../../../../packages/cwrc-leafwriter/src/autoTagging/originPlaceMatch';

export interface EntitySqliteReadRequest {
  databasePath: string;
  kind: SqliteEntityKind;
  query: string;
}

export interface EntitySqliteGetRequest {
  databasePath: string;
  entityId: string;
}

export type EntitySqlitePanelGetRequest = EntitySqliteGetRequest;

export interface EntitySqliteCandidatesRequest {
  databasePath: string;
  kind: SqliteEntityKind;
}

export interface EntitySqliteListIdsRequest {
  databasePath: string;
  kind?: SqliteEntityKind;
}

export interface EntitySqliteXmlRequest {
  databasePath: string;
}

export interface EntitySqliteImportXmlRequest extends EntitySqliteXmlRequest {
  xml: string;
}

export interface EntitySqliteUpdateNamesRequest extends UpdateNamesByTextInput {
  databasePath: string;
}

export interface EntitySqliteTombstoneNamesRequest {
  databasePath: string;
  entityId: string;
  text: string;
  reason?: string;
}

export interface EntitySqliteUpdateDescriptionRequest {
  databasePath: string;
  entityId: string;
  description: string | null;
}

export interface EntitySqliteUpdateSubtypeRequest {
  databasePath: string;
  entityId: string;
  subtype: string | null;
}

export interface EntitySqliteNotesRequest {
  databasePath: string;
  entityId: string;
}

export interface EntitySqliteSetNoteRequest extends EntitySqliteNotesRequest {
  xml: string;
}

export interface EntitySqliteRemoveNameRequest {
  databasePath: string;
  entityId: string;
  text: string;
}

export interface EntitySqliteAddNameRequest extends AddNameInput {
  databasePath: string;
}

export interface EntitySqliteSetUserEntityDateRequest extends SetUserEntityDateInput {
  databasePath: string;
}

export interface EntitySqliteSetUserWorkDateRequest extends SetUserWorkDateInput {
  databasePath: string;
}

export interface EntitySqliteSetWorkTypeRequest extends SetWorkTypeInput {
  databasePath: string;
}

export interface EntitySqliteAddLabeledValueRequest extends AddLabeledValueInput {
  databasePath: string;
}

export interface EntitySqliteAddOfficeRequest extends AddOfficeValueInput {
  databasePath: string;
}

export interface EntitySqliteNobleTitleRequest {
  databasePath: string;
  entityId: string;
  input: NobleTitleMutationInput;
}

export interface EntitySqliteUpdateNobleTitleRequest extends EntitySqliteNobleTitleRequest {
  key: string;
}

export interface EntitySqliteSetUserWorkAuthorsRequest extends SetUserWorkAuthorsInput {
  databasePath: string;
}

export interface EntitySqliteAuthorityRefRequest extends AuthorityRefInput {
  databasePath: string;
}

export interface EntitySqliteAssertionRequest {
  databasePath: string;
  entityId: string;
  key: string;
}

export interface EntitySqliteRenamePrimaryNameRequest {
  databasePath: string;
  entityId: string;
  text: string;
}

export interface EntitySqliteRenameNameByTextRequest {
  databasePath: string;
  entityId: string;
  fromText: string;
  toText: string;
  /** `translation` updates a gloss. Null is a name stored with no type. */
  nameType: string | null;
}

export interface EntitySqliteAddPersonLabelRequest {
  databasePath: string;
  entityId: string;
  kind: import('./repository').PersonLabelKind;
  text: string;
}

export interface EntitySqliteSetRecordLinkRequest {
  databasePath: string;
  entityId: string;
  keys: string[];
  recordId: string | null;
}

export interface EntitySqliteRenamePersonLabelRequest {
  databasePath: string;
  entityId: string;
  key: string;
  text: string;
}

export interface EntitySqliteRemoveTypedNameRequest {
  databasePath: string;
  entityId: string;
  text: string;
  /** `translation` removes a gloss. Null is a name stored with no type. */
  nameType: string | null;
}

export interface EntitySqliteSetOriginReferenceRequest {
  databasePath: string;
  entityId: string;
  key: string;
  reference: string;
}

export interface EntitySqliteSetRomanizedNameRequest {
  databasePath: string;
  entityId: string;
  text: string;
  language?: string;
}

export interface EntitySqliteAutoCleanNamesRequest {
  databasePath: string;
}

export interface EntitySqliteAutoCleanNamesResult {
  dedupedNames: number;
  removedNan: number;
  removedInvalidFamilyGiven: number;
  removedUntyped: number;
  promotedRomanizations: number;
}

export interface EntitySqliteAutoCleanPreviewItem {
  action: AutoCleanPreviewAction;
  entityId: string;
  text: string;
  rowId: number | null;
}

export interface EntitySqliteApplyAutoCleanPreviewRequest {
  databasePath: string;
  items: EntitySqliteAutoCleanPreviewItem[];
}

export interface EntitySqliteApplyConcordanceRequest {
  databasePath: string;
  associations: SqliteConcordanceAssociation[];
}

export interface EntitySqliteRejectConcordanceRequest {
  databasePath: string;
  association: SqliteConcordanceAssociation;
  entityId?: string;
  reason?: string;
}

export interface EntitySqliteMarkDuplicateIntentionalRequest {
  databasePath: string;
  entityIds: string[];
}

export interface EntitySqliteBackfillDecisionTargetsRequest {
  databasePath: string;
}

export interface EntitySqliteSoftDeleteRequest {
  databasePath: string;
  entityId: string;
}

export interface EntitySqliteMergeRequest {
  databasePath: string;
  keepId: string;
  dropIds: string[];
}

export interface EntitySqliteCreateRelationRequest {
  databasePath: string;
  subjectEntityId: string;
  objectEntityId: string;
  relationType: string;
  symmetric?: boolean;
  reference?: string | null;
}

export interface EntitySqliteListRelationsRequest {
  databasePath: string;
  entityId: string;
}

export interface EntitySqliteUpdateRelationStatusRequest {
  databasePath: string;
  relationId: number;
  status: SqliteValueStatus;
}

export interface EntitySqliteCreatePopulatedRequest extends CreatePopulatedEntityInput {
  databasePath: string;
}

export interface EntitySqliteGetCentralIdRequest {
  databasePath: string;
  entityId: string;
  userStableId: string;
}

export interface EntitySqliteSetCentralMappingRequest {
  databasePath: string;
  entityId: string;
  userStableId: string;
  centralId: string;
}

export interface EntitySqliteFindByAuthorityRequest {
  databasePath: string;
  kind: SqliteEntityKind;
  type: string;
  value: string;
}

export interface EntitySqliteFindByNameDatesRequest {
  databasePath: string;
  kind: SqliteEntityKind;
  name: string;
  startYear?: number | null;
  endYear?: number | null;
}

export interface EntitySqliteForceRejectAssertionRequest {
  databasePath: string;
  entityId: string;
  key: string;
}

const DECISION_TARGET_BACKFILL_META = 'decision_targets_backfill_v1';

const repositories = new Map<string, EntitySqliteRepository>();

/**
 * Shared, process-wide open repository per connection. Accepts either an
 * already-resolved connection/path, or a renderer-safe `EntityDbConnectionRef`
 * (a plain local path, or the `grognard-turso:` sentinel) — the latter is
 * resolved here, filling in the auth token from encrypted storage, so every
 * one of this file's exported functions can keep passing `request.databasePath`
 * straight through unchanged. Keyed by a stable string derived from the
 * resolved connection (see entityDbConnectionKey).
 */
export const repositoryFor = async (
  ref: EntityDbConnectionRef | EntityDbConnectionInput,
): Promise<EntitySqliteRepository> => {
  const connection = typeof ref === 'string' ? await resolveConnectionRef(ref) : ref;
  const key = entityDbConnectionKey(connection);
  const existing = repositories.get(key);
  if (existing) return existing;
  const repository = await EntitySqliteRepository.open(connection);
  repositories.set(key, repository);
  return repository;
};

const validDatabasePath = (ref: EntityDbConnectionRef): boolean => {
  const parsed = parseConnectionRef(ref);
  return (
    parsed.backend === 'turso' || path.basename(parsed.path).toLowerCase() === 'entities.sqlite'
  );
};

/** Drop-in for `fs.access`, aware of the Turso sentinel: no local file to check there. */
const assertConnectionExists = async (ref: EntityDbConnectionRef): Promise<void> => {
  const parsed = parseConnectionRef(ref);
  if (parsed.backend === 'turso') return;
  await fs.access(parsed.path);
};

export async function searchEntitySqlite(
  request: EntitySqliteReadRequest & { limit?: number },
): Promise<SqliteEntityLookupResult[] | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).searchNames(
    request.kind,
    request.query,
    request.limit ?? 20,
  );
}

export async function getEntitySqlite(
  request: EntitySqliteGetRequest,
): Promise<SqliteEntityPanelSummary | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).getPanelSummary(request.entityId);
}

export async function getEntitySqlitePanelSummary(
  request: EntitySqlitePanelGetRequest,
): Promise<SqliteEntityPanelSummary | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).getPanelSummary(request.entityId);
}

export async function getEntitySqliteDatabaseId(databasePath: string): Promise<string | null> {
  if (!validDatabasePath(databasePath)) throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(databasePath)).getDatabaseId();
}

export async function listEntitySqliteIds(
  request: EntitySqliteListIdsRequest,
): Promise<string[] | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).listEntityIds(request.kind);
}

export async function listEntitySqlitePanelSummaries(
  request: EntitySqliteListIdsRequest,
): Promise<SqliteEntityPanelSummary[] | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  const repository = await repositoryFor(request.databasePath);
  return repository.listPanelSummaries(request.kind, await repository.listConcordanceRejections());
}

export async function listEntitySqliteAuthorityDuplicates(
  databasePath: string,
): Promise<SqliteDuplicateGroup[] | null> {
  if (!validDatabasePath(databasePath)) throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(databasePath);
  } catch {
    return null;
  }
  await backfillEntitySqliteDecisionTargets({ databasePath });
  return (await repositoryFor(databasePath)).listAuthorityDuplicates();
}

export async function applyEntitySqliteConcordance(
  request: EntitySqliteApplyConcordanceRequest,
): Promise<SqliteConcordanceImportResult> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).applyConcordanceAssociations(
    request.associations,
  );
}

export async function rejectEntitySqliteConcordance(
  request: EntitySqliteRejectConcordanceRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).rejectConcordance(
    request.association,
    request.entityId,
    request.reason,
  );
}

export async function markEntitySqliteDuplicateIntentional(
  request: EntitySqliteMarkDuplicateIntentionalRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).markDuplicateIntentional(request.entityIds);
}

/**
 * One-time repair: copy `@target` from the sibling `entities.xml` into
 * `entity_decisions.target_refs` when an earlier import dropped them.
 */
export async function backfillEntitySqliteDecisionTargets(
  request: EntitySqliteBackfillDecisionTargetsRequest,
): Promise<DecisionTargetBackfillReport | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  const repository = await repositoryFor(request.databasePath);
  if ((await repository.getMetadata(DECISION_TARGET_BACKFILL_META)) === 'done') {
    return { updated: 0, inserted: 0, unchanged: 0 };
  }
  const xmlPath = request.databasePath.replace(/entities\.sqlite$/i, 'entities.xml');
  // No initializer: every path out of the `catch` below returns, so `xml` is
  // definitely assigned by the time it is read.
  let xml: string;
  try {
    xml = await fs.readFile(xmlPath, 'utf-8');
    if (xml.charCodeAt(0) === 0xfeff) xml = xml.slice(1);
  } catch {
    await repository.setMetadata(DECISION_TARGET_BACKFILL_META, 'done');
    return { updated: 0, inserted: 0, unchanged: 0 };
  }
  const report = await backfillDecisionTargetsFromXml(repository, xml);
  await repository.setMetadata(DECISION_TARGET_BACKFILL_META, 'done');
  return report;
}

export async function listEntitySqliteCandidates(
  request: EntitySqliteCandidatesRequest,
): Promise<SqliteEntityCandidateRecord[] | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).listCandidateRecords(request.kind);
}

export async function updateEntitySqliteNames(
  request: EntitySqliteUpdateNamesRequest,
): Promise<number> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).updateNamesByText(request);
}

export async function tombstoneEntitySqliteNames(
  request: EntitySqliteTombstoneNamesRequest,
): Promise<number> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).tombstoneNamesByText(
    request.entityId,
    request.text,
    request.reason,
  );
}

export async function updateEntitySqliteDescription(
  request: EntitySqliteUpdateDescriptionRequest,
): Promise<void> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  (await repositoryFor(request.databasePath)).updateDescription(
    request.entityId,
    request.description,
  );
}

export async function updateEntitySqliteSubtype(
  request: EntitySqliteUpdateSubtypeRequest,
): Promise<void> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  (await repositoryFor(request.databasePath)).updateSubtype(request.entityId, request.subtype);
}

export async function getEntitySqliteNotes(
  request: EntitySqliteNotesRequest,
): Promise<SqliteEntityNote[]> {
  return (await repositoryFor(request.databasePath)).getEntityNotes(request.entityId);
}

export async function setEntitySqliteNote(request: EntitySqliteSetNoteRequest): Promise<void> {
  (await repositoryFor(request.databasePath)).setEntityNote(request.entityId, request.xml);
}

export async function removeEntitySqliteName(
  request: EntitySqliteRemoveNameRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).removeNameByText(
    request.entityId,
    request.text,
  );
}

export async function addEntitySqliteName(
  request: EntitySqliteAddNameRequest,
): Promise<import('./repository').SqliteName> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).addName(request);
}

export async function setEntitySqliteUserDate(
  request: EntitySqliteSetUserEntityDateRequest,
): Promise<void> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  (await repositoryFor(request.databasePath)).setUserEntityDate(request);
}

export async function setEntitySqliteUserWorkDate(
  request: EntitySqliteSetUserWorkDateRequest,
): Promise<void> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  (await repositoryFor(request.databasePath)).setUserWorkDate(request);
}

export async function setEntitySqliteWorkType(
  request: EntitySqliteSetWorkTypeRequest,
): Promise<void> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  (await repositoryFor(request.databasePath)).setWorkType(request);
}

export async function addEntitySqliteNationality(
  request: EntitySqliteAddLabeledValueRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).addNationality(request);
}

export async function addEntitySqliteOrigin(
  request: EntitySqliteAddLabeledValueRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).addOrigin(request);
}

export async function addEntitySqliteOffice(
  request: EntitySqliteAddOfficeRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).addOffice(request);
}

export async function addEntitySqliteNobleTitle(
  request: EntitySqliteNobleTitleRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).addNobleTitle(request.entityId, request.input);
}

export async function updateEntitySqliteNobleTitle(
  request: EntitySqliteUpdateNobleTitleRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).updateNobleTitle(
    request.entityId,
    request.key,
    request.input,
  );
}

export async function setEntitySqliteUserWorkAuthors(
  request: EntitySqliteSetUserWorkAuthorsRequest,
): Promise<void> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  (await repositoryFor(request.databasePath)).setUserWorkAuthors(request);
}

export async function attachEntitySqliteAuthority(
  request: EntitySqliteAuthorityRefRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).attachAuthority(request);
}

export async function decoupleEntitySqliteAuthority(
  request: EntitySqliteAuthorityRefRequest,
): Promise<number> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).decoupleAuthority(request);
}

export async function rejectEntitySqliteAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).rejectAssertion(request.entityId, request.key);
}

export async function restoreEntitySqliteAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).restoreAssertion(
    request.entityId,
    request.key,
  );
}

export async function removeEntitySqliteAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).removeAssertion(request.entityId, request.key);
}

export async function validateEntitySqliteAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).validateAssertion(
    request.entityId,
    request.key,
  );
}

export async function acceptEntitySqliteDateAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).acceptDateAssertion(
    request.entityId,
    request.key,
  );
}

export async function acceptEntitySqliteGeoAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).acceptGeoAssertion(
    request.entityId,
    request.key,
  );
}

export async function acceptEntitySqliteDescriptionAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).acceptDescriptionAssertion(
    request.entityId,
    request.key,
  );
}

export async function acceptEntitySqliteAdminLevelAssertion(
  request: EntitySqliteAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).acceptAdminLevelAssertion(
    request.entityId,
    request.key,
  );
}

export async function setEntitySqliteOriginReference(
  request: EntitySqliteSetOriginReferenceRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).setOriginReference(
    request.entityId,
    request.key,
    request.reference,
  );
}

export async function renameEntitySqlitePrimaryName(
  request: EntitySqliteRenamePrimaryNameRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).renamePrimaryName(
    request.entityId,
    request.text,
  );
}

export async function renameEntitySqliteNameByText(
  request: EntitySqliteRenameNameByTextRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).renameNameByText(
    request.entityId,
    request.fromText,
    request.toText,
    request.nameType,
  );
}

export async function addEntitySqlitePersonLabel(
  request: EntitySqliteAddPersonLabelRequest,
): Promise<import('./repository').PersonLabelAddResult> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).addPersonLabel(
    request.entityId,
    request.kind,
    request.text,
  );
}

export async function renameEntitySqlitePersonLabel(
  request: EntitySqliteRenamePersonLabelRequest,
): Promise<import('./repository').PersonLabelRenameResult> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).renamePersonLabel(
    request.entityId,
    request.key,
    request.text,
  );
}

export async function removeEntitySqliteTypedName(
  request: EntitySqliteRemoveTypedNameRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).removeTypedName(
    request.entityId,
    request.text,
    request.nameType,
  );
}

export async function setEntitySqliteRomanizedName(
  request: EntitySqliteSetRomanizedNameRequest,
): Promise<void> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  (await repositoryFor(request.databasePath)).setRomanizedName(
    request.entityId,
    request.text,
    request.language,
  );
}

export async function autoCleanEntitySqliteNames(
  request: EntitySqliteAutoCleanNamesRequest,
): Promise<EntitySqliteAutoCleanNamesResult> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).autoCleanNames();
}

export async function previewAutoCleanEntitySqliteNames(
  request: EntitySqliteAutoCleanNamesRequest,
  lookup?: PlaceLookup,
): Promise<EntitySqliteAutoCleanPreviewItem[]> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).previewAutoCleanNames(lookup);
}

export async function applyAutoCleanPreviewEntitySqlite(
  request: EntitySqliteApplyAutoCleanPreviewRequest,
  lookup?: PlaceLookup,
): Promise<number> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).applyAutoCleanPreview(
    request.items,
    undefined,
    lookup,
  );
}

export async function softDeleteEntitySqlite(
  request: EntitySqliteSoftDeleteRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).softDeleteEntity(request.entityId);
}

export async function mergeEntitySqlite(
  request: EntitySqliteMergeRequest,
): Promise<SqliteMergeResult> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).mergeEntities(request.keepId, request.dropIds);
}

export async function createEntitySqliteRelation(
  request: EntitySqliteCreateRelationRequest,
): Promise<number> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).createRelation({
    subjectEntityId: request.subjectEntityId,
    objectEntityId: request.objectEntityId,
    relationType: request.relationType,
    symmetric: request.symmetric,
    reference: request.reference,
  });
}

export async function listEntitySqliteRelations(
  request: EntitySqliteListRelationsRequest,
): Promise<SqliteEntityRelation[]> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).listRelationsForEntity(request.entityId);
}

export async function updateEntitySqliteRelationStatus(
  request: EntitySqliteUpdateRelationStatusRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).updateRelationStatus(
    request.relationId,
    request.status,
  );
}

export async function createPopulatedEntitySqlite(
  request: EntitySqliteCreatePopulatedRequest,
): Promise<unknown> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  const { databasePath: _databasePath, ...input } = request;
  return (await repositoryFor(request.databasePath)).createPopulatedEntity(input);
}

export async function applyEntitySqliteAuthorityBackfillPatch(
  request: AuthorityBackfillPatch & { databasePath: string },
  lookup?: PlaceLookup,
): Promise<AuthorityBackfillPatchResult> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  const { databasePath: _databasePath, ...patch } = request;
  const repository = await repositoryFor(request.databasePath);
  const result = await repository.applyAuthorityBackfillPatch(patch);
  // Imported places of origin that carry an authority id are linked at once.
  if (lookup && patch.origins?.length) {
    try {
      await repository.linkOriginsByAuthority(lookup, patch.entityId);
    } catch (error) {
      console.warn('[entity-db] could not link places of origin', error);
    }
  }
  return result;
}

/**
 * Link imported places of origin that carry an authority id: those of the
 * people named, or everyone's after a whole-database import. A failure never
 * fails the import.
 */
async function linkImportedOrigins(
  repository: EntitySqliteRepository,
  lookup?: PlaceLookup,
  entityIds?: readonly string[],
): Promise<void> {
  if (!lookup) return;
  try {
    for (const entityId of entityIds ?? [undefined]) {
      await repository.linkOriginsByAuthority(lookup, entityId);
    }
  } catch (error) {
    console.warn('[entity-db] could not link places of origin', error);
  }
}

export async function reconcileEntitySqliteXmlExtractedData(
  request: XmlExtractedRefreshInput & { databasePath: string },
  lookup?: PlaceLookup,
): Promise<XmlExtractedRefreshResult> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  const { databasePath: _databasePath, ...input } = request;
  const repository = await repositoryFor(request.databasePath);
  const result = await repository.reconcileXmlExtractedData(input);
  await linkImportedOrigins(repository, lookup, [
    ...new Set(input.wrappers.map((wrapper) => wrapper.entityId)),
  ]);
  return result;
}

export async function getEntitySqliteContentHash(request: {
  databasePath: string;
  entityId: string;
}): Promise<string | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return computeEntityContentHash(await repositoryFor(request.databasePath), request.entityId);
}

export async function replaceEntitySqliteContent(request: {
  sourceDatabasePath: string;
  sourceEntityId: string;
  targetDatabasePath: string;
  targetEntityId: string;
}): Promise<{ changed: boolean }> {
  if (
    !validDatabasePath(request.sourceDatabasePath) ||
    !validDatabasePath(request.targetDatabasePath)
  ) {
    throw new Error('Invalid entity SQLite database path.');
  }
  const source = await repositoryFor(request.sourceDatabasePath);
  const target = await repositoryFor(request.targetDatabasePath);
  const result = await replaceEntityContentBetween(
    source,
    request.sourceEntityId,
    target,
    request.targetEntityId,
  );
  return { changed: result.changed };
}

export async function getEntitySqliteCentralId(
  request: EntitySqliteGetCentralIdRequest,
): Promise<string | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).getCentralId(
    request.entityId,
    request.userStableId,
  );
}

export async function setEntitySqliteCentralMapping(
  request: EntitySqliteSetCentralMappingRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).setCentralMapping(
    request.entityId,
    request.userStableId,
    request.centralId,
  );
}

export async function clearEntitySqliteCentralMapping(
  request: EntitySqliteGetCentralIdRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).clearCentralMapping(
    request.entityId,
    request.userStableId,
  );
}

export async function listEntitySqliteMappingsByCentralIds(request: {
  databasePath: string;
  userStableId: string;
  centralIds: string[];
}): Promise<{ projectEntityId: string; centralId: string; label: string | null }[]> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return [];
  }
  return (await repositoryFor(request.databasePath)).listMappingsByCentralIds(
    request.userStableId,
    request.centralIds,
  );
}

export async function listEntitySqliteAllCentralMappings(request: {
  databasePath: string;
  userStableId: string;
}): Promise<{ projectEntityId: string; centralId: string }[]> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return [];
  }
  return (await repositoryFor(request.databasePath)).listAllCentralMappingsForUser(
    request.userStableId,
  );
}

export async function listEntitySqliteLinkedCentralIds(request: {
  databasePath: string;
  userStableId: string;
}): Promise<string[] | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).listLinkedCentralIds(request.userStableId);
}

export async function countEntitySqliteUnlinked(request: {
  databasePath: string;
  userStableId: string;
}): Promise<number | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).countUnlinkedForUser(request.userStableId);
}

export async function countEntitySqliteEntities(request: {
  databasePath: string;
}): Promise<number | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).countActiveEntities();
}

export async function findEntitySqliteByAuthority(
  request: EntitySqliteFindByAuthorityRequest,
): Promise<string[]> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return [];
  }
  return (await repositoryFor(request.databasePath)).findAllEntityIdsByAuthority(
    request.kind,
    request.type,
    request.value,
  );
}

export async function findEntitySqliteByNameDates(
  request: EntitySqliteFindByNameDatesRequest,
): Promise<string | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return (await repositoryFor(request.databasePath)).findEntityIdByNameDates(
    request.kind,
    request.name,
    request.startYear,
    request.endYear,
  );
}

export async function forceRejectEntitySqliteAssertion(
  request: EntitySqliteForceRejectAssertionRequest,
): Promise<boolean> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).forceRejectAssertion(
    request.entityId,
    request.key,
  );
}

export async function exportEntitySqliteXml(
  request: EntitySqliteXmlRequest,
): Promise<string | null> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  try {
    await assertConnectionExists(request.databasePath);
  } catch {
    return null;
  }
  return exportEntitiesXml(await repositoryFor(request.databasePath));
}

export async function importEntitySqliteXml(
  request: EntitySqliteImportXmlRequest,
  lookup?: PlaceLookup,
): Promise<XmlImportReport> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  const repository = await repositoryFor(request.databasePath);
  const report = await importEntitiesXml(repository, request.xml, { replace: true });
  await linkImportedOrigins(repository, lookup);
  return report;
}

export async function closeEntitySqliteReadRepositories(): Promise<void> {
  await Promise.all(Array.from(repositories.values(), (repository) => repository.close()));
  repositories.clear();
}

export async function setEntitySqliteRecordLink(
  request: EntitySqliteSetRecordLinkRequest,
): Promise<boolean> {
  return (await repositoryFor(request.databasePath)).setRecordLink(
    request.entityId,
    request.keys,
    request.recordId,
  );
}

export interface EntitySqlitePlaceForAuthorityRequest {
  databasePath: string;
  choice: PlaceChoice;
}

export async function placeForAuthorityEntitySqlite(
  request: EntitySqlitePlaceForAuthorityRequest,
): Promise<string> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).placeForAuthority(request.choice);
}

export type EntitySqliteOriginGroupsRequest = OriginGroupRequest & { databasePath: string };

export async function originGroupsEntitySqlite(
  request: EntitySqliteOriginGroupsRequest,
): Promise<OriginGroupResponse> {
  if (!validDatabasePath(request.databasePath))
    throw new Error('Invalid entity SQLite database path.');
  return (await repositoryFor(request.databasePath)).originGroups(request);
}
