/**
 * SQLite schema for the live CEDB/PEDB entity store.
 *
 * XML remains the interchange format during migration, but this schema is the
 * runtime authority. Keep migrations append-only: a database may be opened by
 * a later application version and upgraded exactly once per version.
 */

import type { EntityDbBackend } from './backend';

export const ENTITY_DB_SCHEMA_VERSION = 16;

const migration1 = `
CREATE TABLE IF NOT EXISTS entities (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('person', 'place', 'work', 'office', 'org')),
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS entities_kind_idx ON entities(kind);
CREATE INDEX IF NOT EXISTS entities_updated_idx ON entities(updated_at);

CREATE TABLE IF NOT EXISTS people (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE RESTRICT,
  family_name TEXT,
  given_name TEXT
);

CREATE TABLE IF NOT EXISTS places (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE RESTRICT,
  latitude REAL,
  longitude REAL
);

CREATE TABLE IF NOT EXISTS works (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS offices (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS organizations (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS entity_names (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (length(trim(text)) > 0),
  name_type TEXT,
  language TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS entity_names_entity_idx ON entity_names(entity_id);
CREATE INDEX IF NOT EXISTS entity_names_text_idx ON entity_names(text COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS entity_names_active_idx ON entity_names(status, text COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS entity_authorities (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  authority_type TEXT NOT NULL,
  authority_value TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT 'authority' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (entity_id, authority_type, authority_value)
);

CREATE INDEX IF NOT EXISTS entity_authorities_lookup_idx
  ON entity_authorities(authority_type, authority_value, status);

CREATE TABLE IF NOT EXISTS entity_dates (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  date_kind TEXT NOT NULL,
  start_year INTEGER,
  end_year INTEGER,
  start_precision TEXT,
  end_precision TEXT,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS entity_dates_entity_idx ON entity_dates(entity_id, date_kind);

CREATE TABLE IF NOT EXISTS person_nationalities (
  id INTEGER PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(entity_id) ON DELETE CASCADE,
  nationality_entity_id TEXT REFERENCES entities(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  reference TEXT,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS person_origins (
  id INTEGER PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(entity_id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  reference TEXT,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS person_titles (
  id INTEGER PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(entity_id) ON DELETE CASCADE,
  dynasty TEXT,
  place_name TEXT NOT NULL,
  role_name TEXT NOT NULL,
  posthumous_name TEXT,
  reference TEXT,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_authors (
  id INTEGER PRIMARY KEY,
  work_id TEXT NOT NULL REFERENCES works(entity_id) ON DELETE CASCADE,
  person_id TEXT REFERENCES people(entity_id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  reference TEXT,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_tombstones (
  id INTEGER PRIMARY KEY,
  entity_id TEXT REFERENCES entities(id) ON DELETE CASCADE,
  table_name TEXT NOT NULL,
  row_id INTEGER NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (table_name, row_id)
);

CREATE TABLE IF NOT EXISTS entity_provenance (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  table_name TEXT NOT NULL,
  row_id INTEGER NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  recorded_at TEXT NOT NULL,
  UNIQUE (table_name, row_id)
);

CREATE TABLE IF NOT EXISTS central_mappings (
  project_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  central_entity_id TEXT NOT NULL,
  user_stable_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_entity_id, user_stable_id)
);

CREATE INDEX IF NOT EXISTS central_mappings_central_idx
  ON central_mappings(central_entity_id, user_stable_id);

CREATE TABLE IF NOT EXISTS sync_state (
  project_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  central_entity_id TEXT NOT NULL,
  central_revision INTEGER NOT NULL,
  project_revision INTEGER NOT NULL,
  central_hash TEXT NOT NULL,
  project_hash TEXT NOT NULL,
  synced_at TEXT NOT NULL,
  PRIMARY KEY (project_entity_id, central_entity_id)
);

CREATE TABLE IF NOT EXISTS sync_conflicts (
  id INTEGER PRIMARY KEY,
  project_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  central_entity_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  project_revision INTEGER NOT NULL,
  central_revision INTEGER NOT NULL,
  project_snapshot TEXT NOT NULL,
  central_snapshot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS sync_conflicts_open_idx
  ON sync_conflicts(status, project_entity_id, central_entity_id);
`;

const migration2 = `
CREATE TABLE IF NOT EXISTS database_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_metadata (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT 'xml' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS entity_metadata_lookup_idx ON entity_metadata(entity_id, key, status);

CREATE TABLE IF NOT EXISTS entity_xml_fragments (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL,
  xml TEXT NOT NULL,
  UNIQUE (entity_id, ordinal)
);
`;

const migration3 = `
ALTER TABLE entity_names ADD COLUMN name_role TEXT NOT NULL DEFAULT 'variant';

ALTER TABLE entity_dates ADD COLUMN when_value TEXT;
ALTER TABLE entity_dates ADD COLUMN not_before TEXT;
ALTER TABLE entity_dates ADD COLUMN not_after TEXT;
ALTER TABLE entity_dates ADD COLUMN from_value TEXT;
ALTER TABLE entity_dates ADD COLUMN to_value TEXT;
ALTER TABLE entity_dates ADD COLUMN from_circa INTEGER NOT NULL DEFAULT 0 CHECK (from_circa IN (0, 1));
ALTER TABLE entity_dates ADD COLUMN to_circa INTEGER NOT NULL DEFAULT 0 CHECK (to_circa IN (0, 1));
ALTER TABLE entity_dates ADD COLUMN date_system TEXT NOT NULL DEFAULT 'gregorian';
ALTER TABLE entity_dates ADD COLUMN calendar_payload TEXT;
ALTER TABLE entity_dates ADD COLUMN raw_text TEXT;

CREATE TABLE IF NOT EXISTS authority_caches (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  authority_type TEXT NOT NULL,
  source TEXT,
  payload_json TEXT NOT NULL,
  retrieved_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  UNIQUE (entity_id, authority_type, source)
);

CREATE TABLE IF NOT EXISTS entity_decisions (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  decision_type TEXT NOT NULL,
  target_entity_id TEXT REFERENCES entities(id) ON DELETE SET NULL,
  payload_json TEXT,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_relations (
  id INTEGER PRIMARY KEY,
  relation_type TEXT NOT NULL,
  subject_entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  object_entity_id TEXT REFERENCES entities(id) ON DELETE SET NULL,
  active TEXT,
  passive TEXT,
  symmetric INTEGER NOT NULL DEFAULT 0 CHECK (symmetric IN (0, 1)),
  reference TEXT,
  origin TEXT NOT NULL DEFAULT 'xml' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS entity_relations_subject_idx
  ON entity_relations(subject_entity_id, relation_type, status);

CREATE TABLE IF NOT EXISTS person_offices (
  id INTEGER PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(entity_id) ON DELETE CASCADE,
  office_id TEXT REFERENCES offices(entity_id) ON DELETE SET NULL,
  office_label TEXT NOT NULL,
  start_date_id INTEGER REFERENCES entity_dates(id) ON DELETE SET NULL,
  end_date_id INTEGER REFERENCES entity_dates(id) ON DELETE SET NULL,
  reference TEXT,
  origin TEXT NOT NULL DEFAULT 'xml' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS office_classifications (
  id INTEGER PRIMARY KEY,
  office_id TEXT NOT NULL REFERENCES offices(entity_id) ON DELETE CASCADE,
  classification_id TEXT NOT NULL,
  reference TEXT,
  label TEXT,
  origin TEXT NOT NULL DEFAULT 'xml' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_positions (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE CASCADE,
  list_kind TEXT NOT NULL,
  position INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_attributes (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  namespace TEXT,
  name TEXT NOT NULL,
  value TEXT NOT NULL,
  UNIQUE (entity_id, namespace, name)
);

CREATE TABLE IF NOT EXISTS entity_extensions (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL,
  namespace TEXT,
  element_name TEXT NOT NULL,
  xml TEXT NOT NULL,
  UNIQUE (entity_id, ordinal)
);
`;

const migration4 = `
ALTER TABLE person_titles ADD COLUMN place_reference TEXT;
ALTER TABLE person_titles ADD COLUMN role_reference TEXT;
ALTER TABLE person_titles ADD COLUMN posthumous_reference TEXT;
ALTER TABLE person_titles ADD COLUMN when_value TEXT;

ALTER TABLE person_nationalities ADD COLUMN source_ids_json TEXT;
ALTER TABLE person_origins ADD COLUMN name_type TEXT;
`;

const migration5 = `
ALTER TABLE entity_decisions ADD COLUMN target_refs TEXT;
`;

const migration6 = `
ALTER TABLE works ADD COLUMN work_type TEXT
  CHECK (work_type IS NULL OR work_type IN ('book', 'chapter', 'poem', 'painting', 'object'));
`;

/** Unset work types default to book (italic citation styling). */
const migration7 = `
UPDATE works SET work_type = 'book' WHERE work_type IS NULL;
`;

/**
 * Romanizations used to be stored as name_type='translation' (and sometimes as
 * Latin text under zh-Hant). Retag them as 'romanization' with a *-Latn language.
 */
const migration8 = `
UPDATE entity_names
SET name_type = 'romanization',
    updated_at = datetime('now')
WHERE status = 'active'
  AND language LIKE '%Latn%'
  AND (
    name_type IS NULL
    OR TRIM(name_type) = ''
    OR name_type IN ('translation', 'variant')
  );

UPDATE entity_names
SET name_type = 'romanization',
    language = CASE
      WHEN language LIKE 'zh-Hant%' THEN 'zh-Hant-Latn'
      WHEN language LIKE 'zh-Hans%' THEN 'zh-Hans-Latn'
      WHEN language LIKE 'zh%' THEN 'zh-Latn'
      WHEN language IS NULL OR TRIM(language) = '' THEN 'und-Latn'
      ELSE language
    END,
    updated_at = datetime('now')
WHERE status = 'active'
  AND name_type = 'translation'
  AND (language IS NULL OR language = '' OR (language LIKE 'zh%' AND language NOT LIKE '%Latn%'))
  AND text GLOB '*[A-Za-z]*'
  AND text NOT GLOB '*[一-龥]*';
`;

/**
 * Vernacular glosses (fr/en/…) live in entity_translations, not entity_names.
 * Copy remaining name_type='translation' rows that are not romanizations, then
 * remove them from entity_names so search/autocomplete stay clean.
 */
const migration9 = `
CREATE TABLE IF NOT EXISTS entity_translations (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (length(trim(text)) > 0),
  language TEXT NOT NULL CHECK (length(trim(language)) > 0),
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS entity_translations_entity_idx ON entity_translations(entity_id);
CREATE INDEX IF NOT EXISTS entity_translations_lang_idx
  ON entity_translations(entity_id, language, status);

INSERT INTO entity_translations
  (entity_id, text, language, origin, source, status, created_at, updated_at)
SELECT
  entity_id,
  text,
  language,
  origin,
  source,
  status,
  created_at,
  updated_at
FROM entity_names
WHERE status = 'active'
  AND name_type = 'translation'
  AND language IS NOT NULL
  AND TRIM(language) != ''
  AND language NOT LIKE '%Latn%';

DELETE FROM entity_names
WHERE status = 'active'
  AND name_type = 'translation'
  AND language IS NOT NULL
  AND TRIM(language) != ''
  AND language NOT LIKE '%Latn%';
`;

/**
 * Retire dynasty/era spans that pre-0.1.16 builds stored as a person's
 * birth–death. Nationality/dynasty years are filter anchors, never vitals
 * (see `personDates.ts`, `dynastyDatesNeverVitals.test.ts`), but older mints
 * and the pre-`dateSource` Norbert pack let a span like 先秦 (-5999–-220) land
 * on birth/death rows — it then showed as the lifespan on the entity card.
 *
 * Rows are moved to status='withdrawn' (not deleted): every active-status read
 * already ignores them, provenance is kept, and a curious user can still see
 * what was cleared. Three disjoint rules, all scoped to birth/death rows:
 *
 *   A. source = NORBERT. Norbert's upstream `person` table has no year columns
 *      at all, so any NORBERT-attributed birth/death is a dynasty span — clear
 *      it whatever the year or origin.
 *   B. an impossible year: 0 (CBDB "unknown" sentinel) or <= -2200 (before any
 *      historically dated figure in this corpus — only synthetic dynasty floors
 *      such as -5999 sit there).
 *   C. an entity whose only birth and only death are > 150 years apart and
 *      neither is a floruit bound: a lifespan that long is an era span. Catches
 *      CBDB/DILA dynasty ranges and untagged mints without needing a dynasty
 *      table. Left alone when the entity also has a plausible pair, or when the
 *      span came straight from the user's TEI (origin='xml').
 */
const migration10 = `
UPDATE entity_dates
SET status = 'withdrawn', updated_at = datetime('now')
WHERE status = 'active'
  AND date_kind IN ('birth', 'death')
  AND UPPER(COALESCE(source, '')) = 'NORBERT';

UPDATE entity_dates
SET status = 'withdrawn', updated_at = datetime('now')
WHERE status = 'active'
  AND date_kind IN ('birth', 'death')
  AND (start_year = 0 OR start_year <= -2200);

UPDATE entity_dates
SET status = 'withdrawn', updated_at = datetime('now')
WHERE status = 'active'
  AND date_kind IN ('birth', 'death')
  AND COALESCE(start_precision, '') <> 'fl.'
  AND entity_id IN (
    SELECT entity_id
    FROM entity_dates
    WHERE status = 'active'
      AND date_kind IN ('birth', 'death')
      AND origin IN ('user', 'authority')
      AND start_year IS NOT NULL
    GROUP BY entity_id
    HAVING COUNT(*) = 2
      AND COUNT(DISTINCT date_kind) = 2
      AND MAX(CASE WHEN date_kind = 'death' THEN start_year END)
        - MAX(CASE WHEN date_kind = 'birth' THEN start_year END) > 150
  );
`;

/**
 * Widen `entities.kind`'s CHECK constraint to add `'thing'`. SQLite cannot
 * `ALTER ... CHECK` in place, so this rebuilds the table under the same name
 * (the standard SQLite "12-step" procedure, abbreviated for a constraint-only
 * change): copy rows into `entities_new`, drop `entities`, rename. `ALTER
 * TABLE ... RENAME TO` auto-rewrites every other table's `REFERENCES
 * entities(id)` clause to point at the renamed table, so `people`, `works`,
 * `entity_relations`, etc. all keep working with zero changes of their own.
 */
const migration11 = `
CREATE TABLE entities_new (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('person', 'place', 'work', 'office', 'org', 'thing')),
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  deleted_at TEXT
);

INSERT INTO entities_new (id, kind, description, created_at, updated_at, revision, deleted_at)
SELECT id, kind, description, created_at, updated_at, revision, deleted_at FROM entities;

DROP TABLE entities;

ALTER TABLE entities_new RENAME TO entities;

CREATE INDEX IF NOT EXISTS entities_kind_idx ON entities(kind);
CREATE INDEX IF NOT EXISTS entities_updated_idx ON entities(updated_at);

CREATE TABLE IF NOT EXISTS things (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE RESTRICT
);
`;

const migration12 = `
CREATE TABLE IF NOT EXISTS place_locations (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS place_locations_entity_idx ON place_locations(entity_id);
`;

/**
 * Persisted place-cluster support (Phase 5,
 * docs/placename-geo-disambiguation-planning.md): a storage-mode marker plus
 * two new repeatable-assertion tables, following the exact `place_locations`
 * shape (candidate rows, one accepted per entity/authority, provenance via
 * origin/source/status).
 *
 * `place_admin_levels` is a single-value-per-source candidate table, exactly
 * like `place_locations` — the entity's "current" admin level is whichever
 * row is accepted (origin='user'), else the first active row, matching
 * `activeGeo`/`activeDescription`'s selection rule on the XML side.
 *
 * `place_authority_dates` is new structurally: nothing in the schema before
 * this hung a one-to-many child table off an `entity_authorities` row
 * (see investigation notes — `person_offices.start_date_id`/`end_date_id`
 * is a dead 2-slot FK pair, not a working precedent). Each row is one date
 * range asserted by the authority association it belongs to; `ON DELETE
 * CASCADE` means detaching that authority (an existing, unmodified code
 * path — `decoupleAuthority` hard-deletes the `entity_authorities` row)
 * removes its date ranges for free, satisfying Phase 5's delinking
 * requirement without new deletion logic.
 *
 * `place_storage_mode` is a new one-row-per-entity table rather than an
 * `ALTER TABLE places ADD COLUMN` — every existing migration that adds a
 * scalar field this way is safe to replay (tests rewind `user_version` and
 * re-run later migrations against an already-fully-migrated database, e.g.
 * "migration 8 retags legacy Latn translations"), but `ADD COLUMN` is not:
 * SQLite has no `ADD COLUMN IF NOT EXISTS`, so replaying it against a
 * `places` table that already has the column throws "duplicate column
 * name". A standalone `CREATE TABLE IF NOT EXISTS` sidesteps that entirely.
 * Storage mode has no per-source candidates (unlike geo/admin-level, it's
 * an explicit importer decision, not an assertion to accept-among-many), so
 * a single scalar row, keyed by entity id, is enough.
 */
const migration13 = `
CREATE TABLE IF NOT EXISTS place_storage_mode (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE CASCADE,
  storage_mode TEXT NOT NULL CHECK (storage_mode IN ('coordinates', 'id'))
);

CREATE TABLE IF NOT EXISTS place_admin_levels (
  id INTEGER PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (length(trim(level)) > 0),
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'authority', 'xml')),
  source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'withdrawn')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS place_admin_levels_entity_idx ON place_admin_levels(entity_id);

CREATE TABLE IF NOT EXISTS place_authority_dates (
  id INTEGER PRIMARY KEY,
  authority_id INTEGER NOT NULL REFERENCES entity_authorities(id) ON DELETE CASCADE,
  from_year INTEGER,
  to_year INTEGER,
  label TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS place_authority_dates_authority_idx ON place_authority_dates(authority_id);
`;

/**
 * Fixes a bug in this feature's own development, not a data migration:
 * migration13 briefly shipped (locally, mid-development) with `ALTER TABLE
 * places ADD COLUMN storage_mode/admin_level` instead of the
 * `place_storage_mode` table it now creates. Migrations are append-only —
 * once a database records a version as applied, that version's SQL never
 * reruns — so a database that already advanced to version 13 under the old
 * wording never got `place_storage_mode` created, even after the migration13
 * source was corrected. This migration creates it unconditionally
 * (`IF NOT EXISTS`): a no-op for any database that got it from the corrected
 * migration13, and the actual fix for one that didn't. The stray
 * `places.storage_mode`/`places.admin_level` columns an old-migration13
 * database may carry are harmless dead columns, left in place rather than
 * risking a DROP COLUMN against a SQLite version that may not support it.
 */
const migration14 = `
CREATE TABLE IF NOT EXISTS place_storage_mode (
  entity_id TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE CASCADE,
  storage_mode TEXT NOT NULL CHECK (storage_mode IN ('coordinates', 'id'))
);
`;

/**
 * One row per authority id. Some write paths (entity creation, merges, the XML
 * import, place source entries) stored ids as given, so an entity could hold
 * `Wikidata` `Q13544596` and `wikidata` `http://www.wikidata.org/entity/Q13544596`
 * side by side. Applies the rules of `authorityValues.ts` to existing rows:
 *
 * - Group an entity's rows by lower-cased type and normalized value (Wikidata:
 *   the trailing Q-id; VIAF: the trailing number; others: the trimmed value).
 * - Keep one row per group: an active one if any, else rejected, else
 *   withdrawn; lowest id first. Place date ranges move to the kept row, and
 *   identical ranges are then dropped. Provenance and tombstone rows of the
 *   removed rows go too.
 * - Store the kept rows with the canonical type casing and normalized value.
 * - Bump the revision of every changed entity so sync carries the change.
 *
 * Safe to replay: a second run finds nothing to change. Work tables are
 * ordinary tables dropped at the end, not TEMP, so a network backend that runs
 * statements on separate connections still sees them.
 */
const migration15 = `
DROP TABLE IF EXISTS migration15_authority_keys;
DROP TABLE IF EXISTS migration15_authority_drops;

CREATE TABLE migration15_authority_keys AS
WITH base AS (
  SELECT id, entity_id, status, authority_type, authority_value,
         lower(trim(authority_type)) AS t,
         trim(authority_value) AS v,
         rtrim(trim(authority_value), '/') AS vs
  FROM entity_authorities
  WHERE lower(trim(authority_type)) <> 'grognard-central'
), after_slash AS (
  SELECT *, replace(vs, rtrim(vs, replace(vs, '/', '')), '') AS s1 FROM base
), after_colon AS (
  SELECT *, upper(replace(s1, rtrim(s1, replace(s1, ':', '')), '')) AS q FROM after_slash
)
SELECT id, entity_id, status, t, authority_type, authority_value,
  CASE
    WHEN t = 'wikidata' AND q GLOB 'Q[0-9]*' AND substr(q, 2) NOT GLOB '*[^0-9]*' THEN q
    WHEN t = 'viaf' AND s1 <> '' AND s1 NOT GLOB '*[^0-9]*' THEN s1
    ELSE v
  END AS k,
  CASE t
    WHEN 'wikidata' THEN 'Wikidata'
    WHEN 'viaf' THEN 'VIAF'
    WHEN 'cbdb' THEN 'CBDB'
    WHEN 'dila' THEN 'DILA'
    WHEN 'geonames' THEN 'Geonames'
    WHEN 'getty' THEN 'Getty'
    WHEN 'gnd' THEN 'GND'
    WHEN 'norbert' THEN 'NORBERT'
    WHEN 'ndl' THEN 'NDL'
    ELSE trim(authority_type)
  END AS canonical_type
FROM after_colon;

CREATE INDEX migration15_authority_keys_group_idx
  ON migration15_authority_keys(entity_id, t, k);

CREATE TABLE migration15_authority_drops AS
SELECT k1.id AS drop_id, k1.entity_id AS entity_id,
  (SELECT k2.id FROM migration15_authority_keys k2
     WHERE k2.entity_id = k1.entity_id AND k2.t = k1.t AND k2.k = k1.k
     ORDER BY CASE k2.status WHEN 'active' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END, k2.id
     LIMIT 1) AS keep_id
FROM migration15_authority_keys k1
WHERE EXISTS (
  SELECT 1 FROM migration15_authority_keys k3
  WHERE k3.entity_id = k1.entity_id AND k3.t = k1.t AND k3.k = k1.k AND k3.id <> k1.id
);
DELETE FROM migration15_authority_drops WHERE drop_id = keep_id;

UPDATE entities
SET revision = revision + 1,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id IN (SELECT entity_id FROM migration15_authority_drops)
   OR id IN (
     SELECT k.entity_id FROM migration15_authority_keys k
     JOIN entity_authorities ea ON ea.id = k.id
     WHERE ea.authority_value <> k.k OR ea.authority_type <> k.canonical_type
   );

UPDATE place_authority_dates
SET authority_id = (
      SELECT keep_id FROM migration15_authority_drops
      WHERE drop_id = place_authority_dates.authority_id
    ),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE authority_id IN (SELECT drop_id FROM migration15_authority_drops);

DELETE FROM place_authority_dates
WHERE authority_id IN (SELECT keep_id FROM migration15_authority_drops)
  AND EXISTS (
    SELECT 1 FROM place_authority_dates d2
    WHERE d2.authority_id = place_authority_dates.authority_id
      AND d2.id < place_authority_dates.id
      AND d2.from_year IS place_authority_dates.from_year
      AND d2.to_year IS place_authority_dates.to_year
      AND d2.label IS place_authority_dates.label
  );

DELETE FROM entity_provenance
WHERE table_name = 'entity_authorities'
  AND row_id IN (SELECT drop_id FROM migration15_authority_drops);
DELETE FROM entity_tombstones
WHERE table_name = 'entity_authorities'
  AND row_id IN (SELECT drop_id FROM migration15_authority_drops);

DELETE FROM entity_authorities
WHERE id IN (SELECT drop_id FROM migration15_authority_drops);

UPDATE entity_authorities
SET authority_value = (
      SELECT k FROM migration15_authority_keys WHERE migration15_authority_keys.id = entity_authorities.id
    ),
    authority_type = (
      SELECT canonical_type FROM migration15_authority_keys
      WHERE migration15_authority_keys.id = entity_authorities.id
    ),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id IN (
  SELECT k.id FROM migration15_authority_keys k
  JOIN entity_authorities ea ON ea.id = k.id
  WHERE ea.authority_value <> k.k OR ea.authority_type <> k.canonical_type
);

DROP TABLE migration15_authority_drops;
DROP TABLE migration15_authority_keys;
`;

/**
 * A place of origin can link to a place record. The column is separate from
 * `reference`, which keeps the authority's id. Links written earlier as
 * `#place-…` references are copied into it.
 */
const migration16 = `
UPDATE person_origins SET place_entity_id = substr(reference, 2)
  WHERE reference LIKE '#%'
    AND EXISTS (SELECT 1 FROM entities
                 WHERE entities.id = substr(person_origins.reference, 2) AND entities.kind = 'place');
`;

/** Columns a migration adds before its SQL runs, if they are not there yet. */
const ADDED_COLUMNS: Record<number, { table: string; column: string; definition: string }> = {
  16: {
    table: 'person_origins',
    column: 'place_entity_id',
    definition: 'place_entity_id TEXT REFERENCES entities(id) ON DELETE SET NULL',
  },
};

/** Exported for tests that need to seed a database at a specific pre-migration schema version. */
export const migrations: Record<number, string> = {
  1: migration1,
  2: migration2,
  3: migration3,
  4: migration4,
  5: migration5,
  6: migration6,
  7: migration7,
  8: migration8,
  9: migration9,
  10: migration10,
  11: migration11,
  12: migration12,
  13: migration13,
  14: migration14,
  15: migration15,
  16: migration16,
};

/**
 * Migrations that rebuild a table referenced by other tables' foreign keys
 * (rather than only adding/updating rows) must run with FK enforcement off —
 * `PRAGMA foreign_keys` is a documented no-op inside an open transaction, so
 * it has to be toggled here, outside the migration's own BEGIN/COMMIT.
 */
const FOREIGN_KEY_REBUILD_VERSIONS = new Set([11]);

export async function applyEntityDbMigrations(db: EntityDbBackend): Promise<void> {
  await db.exec('PRAGMA foreign_keys = ON;');
  await db.exec('PRAGMA journal_mode = WAL;');
  await db.exec('PRAGMA synchronous = NORMAL;');
  const current = await db.getSchemaVersion();
  if (current > ENTITY_DB_SCHEMA_VERSION) {
    throw new Error(
      `This entity database was created by a newer version of Grognard (database schema ${current}; this version supports up to ${ENTITY_DB_SCHEMA_VERSION}). Please update Grognard to the latest version and try again.`,
    );
  }
  for (let version = current + 1; version <= ENTITY_DB_SCHEMA_VERSION; version += 1) {
    const sql = migrations[version];
    if (!sql) throw new Error(`Missing entity database migration ${version}.`);
    const isRebuild = FOREIGN_KEY_REBUILD_VERSIONS.has(version);
    if (isRebuild) await db.exec('PRAGMA foreign_keys = OFF;');
    try {
      // Use the backend's own transaction() rather than hand-rolled
      // BEGIN/COMMIT/ROLLBACK text: those only share connection state across
      // separate exec() calls for a single persistent local handle
      // (NodeSqliteBackend). A network backend's exec() may run each call on
      // its own logical connection, so raw transaction-control statements
      // don't reliably span multiple exec() calls the way transaction() does.
      await db.transaction(async (tx) => {
        // Migrations must be safe to run again, and SQLite has no
        // `ADD COLUMN IF NOT EXISTS`.
        const added = ADDED_COLUMNS[version];
        const columns = added
          ? ((await tx.all(`PRAGMA table_info(${added.table});`)) as { name: string }[])
          : [];
        if (added && !columns.some((column) => column.name === added.column)) {
          await tx.exec(`ALTER TABLE ${added.table} ADD COLUMN ${added.definition};`);
        }
        await tx.exec(sql);
        if (isRebuild) {
          const violations = await tx.all('PRAGMA foreign_key_check;');
          if (violations.length > 0) {
            throw new Error(
              `Migration ${version} left dangling foreign keys: ${JSON.stringify(violations)}`,
            );
          }
        }
        await tx.setSchemaVersion(version);
      });
    } finally {
      if (isRebuild) await db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}
