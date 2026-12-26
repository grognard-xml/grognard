# Grognard changelog

## 0.0.1–0.0.4-rc.7

- Production and testing of alpha version, distribution chanels, automatic updates, and sibling repos until infrastructure stabilised.

## 0.1.0-beta.1

### Performance and stability

- Established performance baseline on slow Windows test machine
- Virtualised the auto-tagging review list
- App.tsx now keeps Monaco alive after its first Source-mode use, so subsequent Visual ↔ Source switches do not recreate it. Tested, big improvement.
- ui/actions.ts now returns directly to Visual mode when the source buffer is unchanged—skipping both validation and the expensive TinyMCE reload. Tested, big improvement.
- Tree panel work: Tried to improve performance, but with minimal gains. Added a switch to turn off live tracking for older hardware.
- Cut out intentional 1.5-second wait before loading the editor while at once racing with the XML it is trying to load.
- In Windows, command to quit is now carried out with but a slight delay.
- Lazy load panels to keep memory usage down.
- Share desktop schema/document preparation between initial editor setup and the first actual document load.
- Added manifest-driven, range-aware loading for large authority tag packs, with two-century chunks, two-block guard bands, and legacy-pack compatibility.
- Tag-bomb pack reads now bypass the reusable lookup cache, and chunk reads avoid temporary flattened copies. On the slow-machine cutoff test, peak memory fell from about 1.1 GB to 236 MB and the run became visibly faster.
- Cache Norbert wrapper/noble-title expansion across review sessions, invalidate it with authority-pack refreshes, and warm it only after the review pane is idle.
- Norbert review now requires noble titles first and person wrappers second; each stage refreshes against the edited document before ordinary category review is unlocked. Wrapper reconciliation now checks that both sides point to one live PEDB person key and leaves missing, conflicting, or ambiguous cases unresolved.
- Asset and plugin packs no longer overwrite one another for no reason 🤦‍♂️

### Functionality

- Rebuilt Sanmiao date validation panel to work _with_ the script, setting fixed waypoints to calculate around and allowing the user to enter missing date data (needs testing.)
- Disambiguate date filter now falls back to Norbert `dynasties[]` years when `nationality` has labels but no dates — excluding after −78 no longer leaves Northern Zhou / Southern Qi people in as “undated.”
- Disambiguate AI curation defaults off and stays disabled until a verified AI API is configured (same idea as tag-bomb).

### Data

- New items in shared, synchronised project now hydrade an older central database by default rather than insisting that tags be stripped 🤦‍♂️
- Consolidated the database viewer, added note taking.
- Worked out merge conflict mechanics and wiring.
- Added notes to database elements
- Wired fork-merge menu entry
- Bridge conflict “pick a value” UI
- i18n for new sync/dialog strings
- SQLite is now required for live entity indexing, lifecycle checks, and entity counts; XML remains explicit interchange/import-export material
- Avoid full panel reloads on single-field edits
- Finished wordprocessor write paths against SQLite
- Automatically keep ordinary entity-name writes clean: deduplicate same text/type rows, discard literal `nan` placeholders, and remove the malformed `n` + `an` family/given pair. The Clean command still catches older data too.
- Isolated and parsed 3,142 names in authority packs constituting noble titles.
- Rewired database intake process to distinguish between 'display' and 'primary name' and to treat noble titles as distinct from 姓名.
- Ran entity sync test to ensure data integrity under different synchronisation scenarios.
- Compiled full CBDB, Wikidata, VIAF, NDL concordance for authority packs.

### UI

- Monaco now opens with the panels collapsed, cannot scroll down to infinity.
- Made plugin enablement project-specific, filtered the Plugins panel by the project's source
  language, and removed plugin-specific entries from the native Tools menu.
- Removed the tag-boundary undo/redo debug logs.
- Ranked tag-command prefix matches ahead of partial tag-name matches.
- Propagate now matches across visible inline markup, reproduces nested visible tag structure, preserves existing hidden/correction markup, and skips partially pre-tagged occurrences.
- Added a Norbert-branded noble-title action to the selection tag popup when the Norbert plugin is enabled.
- Added a matching Norbert-branded person-wrapper action; filtering for “person” or “wrapper” finds it.
- Database viewer now shows authority badges
- Blocked disambiguation map from zooming outside of tile range
- Cleaned up entities viewer UI a little.
- East Asian date attributes (`LW.dateAuthority`) no longer show raw i18n keys in the attributes panel: synced full strings into commons and package locales, localised the gz helper text, and stopped a hardcoded English Sanmiao error from overriding the translated unavailable message.

### Rewards system

- Lowered bar on two items. Rules should be fixed moving forward.

### Documentation

- Cleaned and provided public-facing documentation, including beta tester guide.

### Patch Changes

[924a08a]

- **Update to Reac 18**
  - Update dependencies

[924a08a]

- Updated dependencies
  - @cwrc/leafwriter@1.2.0
  - @cwrc/leafwriter-storage-service@1.1.0

## 0.1.0-beta.2

### First-run and setup

- Welcome splash now includes a toggle for advanced features (direct XML editing).
- First-run no longer requires choosing an entity-database folder before you can continue: a working default is created deep in app data, and cloud-synced folders are suggested as an optional upgrade. Blank folders are accepted and scaffolded — install must never depend on already having installed, and creating a database must never depend on already having one.
- Simplified the slideshow of loading screens on startup.

### Auto-tagging

- Tag-bomb date filter now follows the same priority as disambiguation: (1) last user choice, (2) active file work year from TEI metadata, (3) no filter. It no longer defaults to the Eastern Han dynasty range.
- Date filters on tag bomb and Disambiguate now cast a slightly wider net than the slider shows: lookup quietly adds 100 years (exclude starts later; limit expands both ends). The UI still shows the nominal cutoff — e.g. exclude-from-500 behaves as 600 under the hood — so near-contemporaries are less likely to vanish now that pack floruit/index years no longer count as birth/death.
- Group & Clean no longer rolls a fief `placeName` into the rank `roleName` inside `<nobleTitle>`; fief and rank stay siblings so ranks do not pollute the offices table.
- Inside `<nobleTitle>`, Disambiguate only queues `placeName`s. Bare ranks auto-resolve (unique PEDB office key, else a Norbert office `ref`); place + role + posthumous can auto-resolve a person when the title maps uniquely. A posthumous name alone does not enter the person queue.
- Chinese projects now treat both Norbert and East Asian dates (`cjk-dates`) as required language plugins: Norbert alone no longer counts as “plugins installed”, so a fresh Chinese project re-prompts / retries until calendars are present too. Enabling also merges the Sanmiao schema contribution (as Japan already did).
- Removed the Disambiguate launcher popup — clicking Disambiguate now starts the review directly (AI curation and caching settings moved to where the rest of the app's settings live, see below).
- Added a small persistent **AI** toggle to the Disambiguate panel itself, between the tag filter and the refresh button, replacing the launcher's one-time checkbox. Persists across sessions (default off); forced on and non-interactive when **Always on** is set in AI API settings.
- New **Always on** option in Settings → AI API: when set, AI curation runs unconditionally wherever it's offered (currently Disambiguate) without a per-run opt-in toggle.
- When **Stream AI results** is off and AI curation is enabled, opening Disambiguate now also warms the AI ranking cache for every pending mention in the background (progress in the bottom bar) — the panel is usable immediately, this just makes navigating mention-to-mention feel instant once it catches up.
- Moved "Disable caching" for disambiguation out of the (now-removed) launcher popup into Settings → Garde-fous.

### Performance and stability

- Serialised boots to avoid a TinyMCE load race that leaves Grognard without an editor pane.

### Editor

- Lock Text no longer undoes autotag apply: removed the IME composition snapshot→`setContent` revert (it raced with `loadDocumentXML` — tags flashed then the pre-apply body came back). Locked typing is still blocked via beforeinput / composition abort without rewriting the document. Also stop re-applying a stale init-time `document.xml` on every `documentLoaded`, always refresh the desktop stored XML snapshot after apply, and treat the tag-bomb `current` path sentinel as the live editor.
- Editor pane now follows the programme's light/dark choice, rather than independently following the OS.
- Fixed: save timestamp was not putting `@version` on `<application>`, causing a validation error in Source mode.
- Monaco now auto-inserts the appropriate closing tag on `</`.
- Fixed entity mentions inserted via the toolbar button landing at the start of the unit instead of at the cursor (including a follow-up where focusing the editor after the entity fetch overwrote the saved caret).
- Lock Text no longer blocks the cursor: it keeps the primary source `contenteditable` instead of pulling it, so caret placement and arrow-key navigation work again while locked. Edits are still blocked via the same input/paste/composition/drop guards TinyMCE's own readonly mode uses; tagging and translation editing are unaffected, as neither relied on `contenteditable=false`.

### Translation panel

- Added LanguageTool spelling and grammar correction.
- Added card flow.
- Fixed buggy footnotes changing place and eating body text.
- Added entity insertion and automatic formatting.
- Translation pane UI overhaul.
- AI translation now blinds tagged entities and Sanmiao dates in the source unit before the model sees them (`{{entity:KEY}}`, `{{date:N}}`, plus Norbert-aware `{{holding:…}}` / `{{as:…}}` for “title held + person appointed as office”). The model is sent only id/kind (and date indices)—never display names—so it cannot expand placeholders into invented wording. After the reply, placeholders become atomic LJBtero entity/date fields.
- Offices with a vernacular gloss default to that gloss alone (no pinyin or characters); other kinds keep their existing recipes. Central-card glosses merge into project entities for display.
- Unkeyed leftover spans (e.g. `<roleName>益州刺史</roleName>`) become `{{opaque:N}}` / `{{as:opaque:N}}`; `nobleTitle` (including nested place/role) is left as plain text for the model to translate until noble titles are wired as entities.
- Adjacent placeholders are spaced (`}} {{`) and double spaces collapsed. Smart-quoted mangled placeholders are repaired before substitute.
- If the model drops required placeholders, the pane resends up to a configurable **Placeholder retry limit** (Settings → AI API, 0–5; default 1). The first attempt always runs; the loop stops early when a retry does not improve the inventory.
- Strips leading temporal prepositions (In/On/…) before date fields and leading office paraphrases (Governor of/…) before entity placeholders when the model adds them anyway.
- Added a toolbar refresh button that re-resolves every LJBtero entity anchor (romanization, characters, translation, dates) against the database and clears cached office glosses, so edits made in the Database Window show up without reopening the pane. Also wired to F5.
- The IME-style autocomplete popup (type to insert an entity anchor) now also suggests Sanmiao date spans from the source unit. Since dates aren't in the entity database, the match keyword is a mechanical, on-the-fly pinyin romanization of the Chinese date text — never stored, purely a typing aid.
- Fixed a save error ("provided markup is invalid XML") that could hit when persisting translation-pane edits — swapped a fragile HTML-string round-trip for a direct DOM import.
- Fixed the translation pane opening blank after leaving the tab (e.g. to edit the entity database) and coming back — re-enter translation mode when the tab is selected again.
- AI translation now splits source `<note>` footnotes out of the main text before translating: each note is stripped to a `{{note:N}}` placeholder, translated independently (its own entities/dates blinded the same way as the main text), and re-inserted as a real `<note place="foot">` footnote — no code changes needed to the existing footnote numbering, it just picks these up like a manually inserted one. A note that fails to translate falls back to its original text rather than failing the whole run.
- **Stream AI results into review as each block finishes** now defaults on.
- New **Translate document** action alongside Generate translation: translates every still-blank unit in the document, one at a time, skipping any unit that already has real text. Progress shows in the bottom bar (same indicator used by background auto-tagging runs), with a cancel button.

### Entity display and data

- Fixed dynasty / floruit / index pack years being imported as if they were birth and death (again). Only `dateSource: 'fine'` biographical years become person vitals; year `0` (CBDB’s unknown sentinel) is rejected; backfill prefers Wikidata/CBDB lifespan over polluted Central/user dates; the sidebar and entity summaries skip year `0`.
- Lookup and backfill now attach Norbert↔CBDB/DILA/Wikidata bridge links from the shipped `norbert/concordance.ndjson` sidecar (and from pack `metadata.crosswalk` when present). This repairs Central entities that were imported with only a NORBERT id, and Lookup no longer skips concordance expansion when adopting a Central hit.
- When a bridge target is already on another Central person with the **same primary name** (typical after importing all of Norbert alongside CBDB/Wikidata), backfill merges the Norbert-only duplicate into that card so badges appear on one entity. Differently-named conflicts are counted in the backfill snackbar for review.
- Card “backfill from authorities” no longer skips the CBDB pack when the A6 reference sqlite is missing: family/given (姓/名) are restored even if they were withdrawn by Central mirror sync, non-fine CBDB birth/death rows (e.g. Southern Qi 479–502 on 陳顯達) are cleared, and the primary lifespan prefers Wikidata then DILA before CBDB so real TEI vitals surface over dynasty-span leftovers.
- Database Window / sidebar bulk backfill no longer tries to ship the full CBDB persons pack (~570MB) into the renderer. It looks up only the linked authority ids in the main process, so select-all no longer hangs forever on “Reading packs…” and then does nothing.
- Long Database Window jobs (backfill, hygiene scan, …) keep running if you switch back to the editor: progress and cancel appear in the bottom bar, same pattern as AI runs and bulk sync.
- Offices are no longer minted with person 姓/名 splits or person-style pinyin (e.g. 平北將軍 → Ping Beijiangjun). The card hides those name types, offers a refresh button, and refresh scrubs leftover family/given rows while repairing the romanization to a concatenated office form.
- Office English/French roleName glosses (CBDB, Huckbot5000, MaxiRicci7000) are written onto entity cards on mint and on refresh. CBDB’s `[Not Yet Translated]` placeholder no longer blocks Huckbot fill, and is never stored as a translation.
- Place+suffix office titles (太守/刺史/令, e.g. 豫章太守 → "Commandery Governor of Yuzhang") that neither pack covers now get a live procedural gloss in-app — same template Huckbot5000 uses offline, applied on tag, disambiguate, lookup, and bulk backfill. French gets a matching naive template (no offline precedent for this pattern yet). Tagged `Huckbot5000 (procedural)` / `MaxiRicci7000 (procedural)` in `entity_translations` so it's distinguishable from pack-sourced glosses; still declines institutional/prefixed/dynasty-glued names rather than inventing a place.
- Attributes panel Lookup is available for `roleName` (office) as well as `placeName`, `orgName`/`org`, and `title` — it no longer depends on the schema mapper recognising the tag.
- Entity display formatting is now kind-aware: places, organisations, offices, and works no longer get the person-only family/given name split. Dates are shown only for people and works (births/deaths and publication dates respectively); places, organisations, and offices never display a dates part.
- Wired up two entity fields that were being silently dropped: generic (non birth/death) existence dates now reach works' entity records instead of being lost, and office classification labels are now surfaced on office entities.
- Added a `work_type` field (book, chapter, poem, painting, object) to entity records, with citation styling to match: books and paintings render in italics, chapters and poems in curly quotes.
- Work entities now default to type `book` (italics) when unset; existing nulls are backfilled on schema migration 7.
- Work-title italics apply only to the romanization: Chinese characters and an English possessive ’s stay upright.
- Work (and other) mentions now append a matching-language translation gloss in parentheses after the Chinese characters, e.g. _Jinshu_ 晉書 (Livre des Jin), from the `entity_translations` table (with a dual-read fallback for legacy `translation` name rows).
- Place (and other) romanizations still lead the display when stored as `translation` + `*-Latn`, and when Latin text was mis-tagged under `zh-Hant`; those rows are no longer mistaken for the parenthetical gloss.
- Romanizations are now stored as name type `romanization` with a `*-Latn` language (schema migration 8 retags legacy `translation`/mis-tagged rows). Vernacular glosses stay `translation`.
- Automatic romanization is kind-aware: persons stay syllable Title Case (`Zhang Heng`); works/orgs/offices concatenate (`Jinshu`); places use a concatenated stem plus a lowercase admin suffix when recognized (`Jiankang jun`).
- Vernacular glosses (fr/en/…) now live in a dedicated `entity_translations` table (schema migration 9), so they no longer pollute name search/autocomplete. The entity editor still shows them as Translation rows; display prefers this table and still accepts legacy `nameType=translation` name rows.
- Vernacular glosses automatically generated upon creation of new entities matching governer/commandant/district chief pattern.
- First-occurrence titles can lead with the vernacular gloss instead of the romanization (`Livre des Jin (Jinshu 晉書)`): per-mention toggle on the entity-display popup, plus a personal per-language default in Translation policy settings. Work italics follow the leading title.
- Missing translations get a dashed “add translation…” nudge in the entity editor (one chip per configured project language) and in the entity-display popup (for the active pane language). Neither inserts placeholder text into the document.
- On those nudge surfaces, “Suggest with AI” can fill the draft gloss for review; the user still saves or adds it. Never auto-writes to the entity store.
- The Database Window's bulk Wikidata refresh now pulls work titles for every language configured in Translation policy settings, not just English plus the desktop UI language. Also fixed: that refresh wasn't passing the desktop UI language at all, so in practice it only ever fetched English titles.
- Office entities can now carry a date range (same date form as works, now offered for offices too), and the auto-tagging disambiguation panel shows each candidate's date range or dynasty when picking between period-specific offices — e.g. distinguishing two entities sharing a title but from different eras. Nothing to render or configure otherwise: which office you tag is which translation you get.
- Offices with a vernacular gloss now default to that gloss alone in the translation pane (no pinyin or characters); the display popup can still re-enable extras. Office gloss lookup falls back between en and fr when one language is missing.
- CBDB (and similar) person dates are no longer lumped together: real floruit earliest/latest (`dateSource: floruit`) is kept as floruit — stored on a `dates` row with precision `fl.`, shown as `fl. A–B` in Disambiguate, entity display, and the sidebar; the person date editor’s `fl.` mode takes a From/To range and writes that row (clearing birth/death so the two do not fight). CBDB index/mean years stay filter-only for the Disambiguate date slider (±30) and are never shown or minted as `fl.`; old pack clues that mislabeled an index year as `fl. YEAR` are scrubbed on load. Pack clue generation restores real floruit and omits index years (recompile packs when convenient for clean NDJSON at source).

### UI and settings

- Fixed a ghost **Delete entity (1)** state in the database panel when jumping to an entity that is not yet linked to the central database: the panel no longer selects the corpus `@key` while browsing central rows (which use different ids), so the delete button no longer lights up with nothing visibly checked.
- Find: active hit now also marks the containing editor line with thick red vertical bars (in addition to orange inline highlight), so matches stay visible when entity/tag highlighting competes on the same row.
- Settings → AI API: **Placeholder retry limit** (0–5, default 1) for AI translation when the model drops required entity/date placeholders.
- Settings panel overhaul.
- Removed legacy popups ('Hey, looks like you're copying... Do you want to learn about copying?').
- Removed legacy help pop-ups.
- F5 now refreshes whichever panel(s) support it — translation pane entity anchors, file explorer tree, and database viewer entities — instead of only being wired one place at a time. File explorer also got a standalone refresh button.
- CSS panel now uses the updated highlighter tab icon instead of the placeholder marker-pen SVG.
- Fixed the Database Window pill reading "Fenêtre base de données" (window base de données) in French — now just "Base de données".
- Fixed the AI API "Connected. Found N model(s)" message (and a few tag-bomb queue messages) rendering literal `{{...}}` template syntax instead of a proper plural — was using an inline ICU plural pattern this app's i18next setup doesn't support; converted to standard singular/plural translation keys.

### Rewards system

- Merit of Persistence (**File saves**) now counts every successful save (`saveCount`), not only distinct file paths — re-saving the same document advances the ladder. Rapid saves are serialised so concurrent Ctrl+S cannot drop counts, and a tag-stats failure no longer skips the achievements pass.
- Ribbon (per-metric class) unlock snackbars now say the classe (e.g. Vème classe, Ordre du Chevron) instead of the overall rank name (e.g. Sergent) — ranks stay for commission; classes are what each ladder awards.
- Medal unlock toasts are held until you save a portrait in Service Record; medals still unlock and persist in the background, and waiting notifications are delivered after the first portrait save.

## 0.1.0-beta.3

### Tooling

- Migrated ESLint 8 → 10 across the monorepo (`.eslintrc.js` → flat `eslint.config.mjs`), which also cleared four of the deprecation warnings `npm install` was printing (`eslint@8`, `@humanwhocodes/config-array`, `@humanwhocodes/object-schema`, `eslint-plugin-markdown`).
- The root lint script (the one CI runs) had excluded `apps/**` and `packages/**` since the config was centralised — CI's `npm run lint` was passing by never looking at any application source. Root lint now actually reaches `scripts/`, `.github/workflows/`, and the other top-level files, and each workspace's own `eslint.config.mjs` now covers its source, including `.tsx`, which no `.eslintrc.js` had ever listed (402 component files had never been linted).
- Ran `eslint --fix` across all five workspaces (178 files): reversed style-only findings — `Array<T>` → `T[]`, `type` → `interface`, `let` → `const`, and 77 stale `eslint-disable` comments that no longer suppressed anything. No behavior change; verified against a captured Prettier baseline and the full test suite before and after.
- Fixed three bugs the newly-enabled linting surfaced:
  - `isEntityType` (`packages/cwrc-leafwriter/src/types/assert.ts`) called the `useTheme()` hook from inside a plain predicate invoked conditionally by two callers — a rules-of-hooks violation that risked "Rendered fewer hooks than expected." Now a pure function taking the theme's entity map as a parameter.
  - `addToRecentDocument` (`apps/commons/src/overmind/storage/actions.tsx`) had `!resource.provider === undefined` instead of `resource.provider === undefined` in its validation guard — a boolean can never equal `undefined`, so a document missing its `provider` was never being rejected.
  - `checkWellFormedness`'s error-position parser (`packages/cwrc-leafwriter/src/utilities/checkWellFormedness.ts`) computed a fallback column with `Number(column[index]?.[1]) ?? 1` — `Number(undefined)` is `NaN`, not `undefined`, so `?? 1` never caught the missing-match case and the fallback silently never applied.
- Continued the `react-hooks/exhaustive-deps` triage across the rest of the monorepo and fixed 5 more real staleness bugs in `cwrc-leafwriter-storage-service`: infinite-scroll pagination that stalled once a user stayed scrolled to the bottom across two loads (`cloud/main/collection/index.tsx`), a sidebar tab selector that didn't react to `owner`/`user` changes (`cloud/sidebar/index.tsx`, and downstream in `mobile-menu.tsx`), and an active-provider indicator that didn't update on provider change (`source-panel/index.tsx`).
- Removed `apps/commons/src/pages/edit/` (`EditPage`/`Editor.tsx`, its `topbar/MainMenu` and `topbar/Meta` subtrees), the `/edit` and `/view` routes, and `EditorModeSelector` — confirmed unreachable: nothing in the app ever navigated to those routes, and `EditorModeSelector` only rendered inside `TopBar`, which only `HomePage` mounts, which always hides it (`page !== 'home'`). `ProjectEditor.tsx` (the `/project` route the desktop app actually uses) is the maintained equivalent.
- Took every workspace's `tsc` from a mix of real and cross-package-noise errors down to genuinely zero real errors:
  - `cwrc-leafwriter-authority-service-custom` had 2012 `tsc` errors from one bad import: `src/index.ts` pulled `AuthorityServiceConfig` from `cwrc-leafwriter`'s types **barrel**, which drags in `Writer`/TinyMCE and needs the `DOM` lib this package's tsconfig doesn't have. Pointed it at the actual `types/authority.ts` file instead, which only depends on `zod`.
  - `authority-pack-lookup.ts` (`cwrc-leafwriter/src/services`) lost a guaranteed-non-empty `row.primaryName` across a reassignment through two gloss-applying functions whose generic signature re-widens the field to optional, even though neither function touches it. Captured the narrowed value once, right after the guard, instead of re-reading `row.primaryName` afterward.
  - `romanize.ts`'s `autoRomanizeForKind`/`romanizeFromAuthorityMetadata` only special-case `'person'`/`'place'`; every other kind already falls through to the same documented default, so the parameter type was needlessly narrower than what callers legitimately pass (`NamedEntityType`, not just the five `RomanizeEntityKind` values). Widened it while keeping autocomplete for the known kinds.
  - `AutoCleanReport` (`cwrc-leafwriter/src/autoTagging/hygiene/autoClean.ts`) is passed straight to i18next's `t()` as the interpolation-values object but had no index signature. Added one — every field was already `number`, so nothing else changed.
  - `ProjectMetadataSaveDeps` (`apps/commons/src/desktop/projectMetadataSave.ts`) hand-declared `reloadTabFromDisk: (...) => Promise<void>` and a loose `notifyViaSnackbar` shape that had drifted from the real functions (`reloadTabFromDisk` genuinely returns a meaningful `boolean`; a proper `NotificationProps` type already existed elsewhere). Pointed both at the real types instead of the stale hand-rolled duplicates.
  - `LeafWriterElectronApi` (`cwrc-leafwriter/src/types/globals.d.ts`) was missing 6 real, implemented, actually-called preload API methods (`listProjectXmlFiles`, `getEncoderName`, `createEntityDatabase`, `createDirectory`, `nativeDialogInvoke`, `onNativeDialogClosed`) — every call site had zero type checking on them. Added them, matching `apps/desktop/src/preload.ts`'s real signatures.
  - `SidebarDatabaseTab.tsx` had two dead comparisons (`type !== 'familyName' && type !== 'givenName'`) that could never be true — that field's real value space only ever has `'family'`/`'given'`; `'familyName'`/`'givenName'` are unrelated field names used elsewhere in the same file for a person model. Removed as no-ops.
  - The remaining 28 `tsc` "errors" reported when checking `cwrc-leafwriter` in isolation are confirmed non-issues: `@src/*` is defined by both `cwrc-leafwriter`'s and `commons`'s tsconfig, pointing at each package's own `src/`, so when `cwrc-leafwriter`'s isolated compile incidentally pulls in a handful of `commons` files (legitimate small cross-package imports), the alias resolves to the wrong package's directory. `cwrc-leafwriter`'s real `build` script is `webpack`, which never runs bare `tsc -p tsconfig.json`, so nothing in the actual pipeline hits this.
- Added `argsIgnorePattern`/`varsIgnorePattern`/`caughtErrorsIgnorePattern: '^_'` to `no-unused-vars` (both the base JS rule and `@typescript-eslint/no-unused-vars`) in `eslint-config-custom` — this codebase's convention for "intentionally unused" (a destructured param kept for documentation, an unused catch binding) is a leading underscore, but the lint config never recognized it, so all 116 such cases across the monorepo were flagged as real unused-variable errors. Real unused vars (non-underscore) are unaffected — confirmed by an unchanged count in the one workspace with none of this pattern.
- Fixed the small, high-signal correctness rules the migration surfaced, several of which were real bugs:
  - `Github.ts`'s `getOrganization` (`cwrc-leafwriter-storage-service/src/providers`) never `await`ed its own API call; `organization.username = organization.login` mutated the still-pending `Promise` object, and that mutation silently vanished when the async function's return value got flattened for the caller. GitHub organizations' `username` field was always `undefined`. Fixed by awaiting and building the result from `response.data`, matching the pattern used everywhere else in the file.
  - `ContextMenu`'s init effect (`cwrc-leafwriter/src/components/contextmenu/index.tsx`) called `initialize()` — an `async` function — without `await`; `if (!initialzed) return` never gated anything, since a `Promise` is always truthy. The context menu could show even when `initialize()` determined there was nothing valid to show it for. Restructured with a cancelable async IIFE inside the effect.
  - `addToRecentDocument`'s cleanup pass (`apps/commons/src/overmind/storage/actions.tsx`) failed completely silently on any error (`catch {}`); now logs via `log.warn`.
  - `openFile` (`apps/commons/src/overmind/project/actions.ts`) had a `try/catch` that only rethrew — dead wrapper, removed.
  - Two rethrows (`textSearchUtils.ts`, `custom-authority-dialog/index.tsx`) dropped the original error's `cause`, losing stack/context for debugging; both now attach `{ cause: error }`.
  - `Entity.ts`'s `setProperty` called `this.hasOwnProperty(...)` directly — a data field literally named `hasOwnProperty` would have shadowed the prototype method and crashed the next call. Switched to `Object.prototype.hasOwnProperty.call(this, ...)`.
  - `SidebarDatabaseTab.tsx`'s async catch-up sync used `new Promise<void>(async (resolve, reject) => {...})` — a synchronous throw before the first `await` (e.g. `onProgress` itself throwing) would have become an unhandled rejection bypassing the outer `catch`. Restructured to a synchronous executor with the async work in an inner IIFE.
- Converted `for (let i = 0; i < arr.length; i++)` to `for...of` in 29 of 30 flagged loops across `cwrc-leafwriter` and `apps/commons` — all were the same shape (index used only to read `arr[i]` once). The 30th (`nobleTitleSpanParser.ts`) was deliberately left as a counting loop: it iterates a string's `.length` purely to push a repeat count, and `for...of` on a string iterates by Unicode code point rather than UTF-16 code unit, so a surrogate-pair character (plausible in this CJK-historical-text tool) would have undercounted and broken the `owner.length === text.length` invariant the function builds. Left with a comment explaining why.
- Converted 321 `@ts-ignore` comments to `@ts-expect-error` across every workspace — not a blind rename, since `@ts-expect-error` errors if the line it suppresses stops having a type error. That immediately exposed 124 unique locations where the original `@ts-ignore` was suppressing nothing at all (stale leftovers from old refactors); deleted those outright instead of converting them. Removing the stale suppressions surfaced two more real bugs:
  - `panels/validation/index.ts`'s error-list builder did `error.target.xpath ?? error.element.xpath`, which crashed with `Cannot read properties of undefined` for any validation error without an `element` (target-only errors, a real case per the type). Fixed with `error.element?.xpath ?? ''`.
  - `cwrc-leafwriter-validator`'s vendored `jsdom-browserified.js` bundle had no type declaration at all; the stale suppression had been masking the gap. Added a `.d.ts` shim reusing `@types/jsdom`'s real `JSDOM` type (already a devDependency).
  - Left `prevent_delete.ts`'s file-level `@ts-nocheck` in place — removing it surfaces ~30 issues (a real but undeclared `editor.writer` runtime augmentation, several genuine null-safety gaps) in delete-key interception logic that's correctness-sensitive, not mechanical. Flagged in the root `readme.md` TODO for its own pass.
- Cleared 56 `no-explicit-any` findings in `cwrc-leafwriter/src/js/schema/mappings/{empty,orlando,tei,teiLite}.ts` for free: these files are literal implementations of the already-defined `SchemaMappingProps`/`EntityMappingProps` interfaces, so TypeScript's contextual typing already knows the real callback signatures (`Element`, `boolean`, `HTMLElement`, `Entity`, `AnnotationsManager`, ...) without any annotation at all — deleting the redundant `: any` made these files strictly more type-checked, not less. The remaining ~342 `no-explicit-any` findings are genuinely dynamic data (a RelaxNG-schema-as-JSON tree, raw GitLab/GitHub API responses, jQuery/DOM interop) that would need real type design per file rather than a mechanical pass — left for a deliberate follow-up rather than rushed.
- Cleared 33 stale `eslint-disable` comments (`(unused-disable directive)` findings) — direct fallout from the `argsIgnorePattern` and `@ts-ignore` sweeps above making the suppressions they carried redundant. Confirmed each was a pure directive-comment line before deleting.
- Fixed 29 of 30 `no-useless-assignment` findings — all the same dead-initializer shape (`let x = default`, unconditionally overwritten in a try/catch, if/else, or switch before ever being read) — by dropping the redundant initial value. Two turned out to be more than style:
  - `tagger.ts`'s `doFind`/`shiftRangeForward`/`shiftRangeBackward` recursion-depth guards ("prevent infinite recursion", `reps > 20`/`reps < 20`) passed `reps++` to the recursive call. Post-increment evaluates to the pre-increment value, and the increment only affects a local about to go out of scope, so the depth counter never actually advanced across recursion levels — the safety cutoffs never fired. Fixed to `reps + 1` in all 3 call sites.
  - `anchor.ts:248`'s `localEnd` isn't a dead initializer at all — it's computed and never used anywhere, while the sibling `createAnchor` function's `rawRange` helper (same file) suggests it was meant to feed into `endOffset` the same way `localStart` feeds `offset`, but that step is missing. Correctness-sensitive (person-wrapper auto-tagging) and unverifiable without live testing, so left as-is and written up in the root `readme.md` TODO rather than guessed at.
- Cleared `no-empty-function` (22) and `no-this-alias` (12) with two targeted `eslint-config-custom` rule options rather than per-instance suppressions, after confirming every remaining instance was a deliberate, consistently-named pattern already used throughout the codebase: `allow: ['arrowFunctions']` for empty callbacks (lazily-assigned `useRef` placeholders, stub fallbacks for unavailable APIs, the `mappings/empty.ts` null-object handlers) and `allowedNames: ['_this', 'self']` for the pre-ES6 `this`-alias idiom, still genuinely needed wherever a jQuery event handler's plain `function` relies on its own `this` (the triggering DOM element) while the callback body also needs the outer class instance. One real dead-code case surfaced in the process: `PublicRepositories` (`cwrc-leafwriter-storage-service`) had a `useEffect(() => {}, [owner])` with no body and no explanation — genuinely inert, removed along with the now-unused `owner` destructure.
- Fixed `no-unsafe-function-type` (13) by replacing the bare `Function` type with real call signatures, mostly by reading what each callback was actually invoked with (`Writer.ts`, `converter.ts`, `message.ts`, `eventManager.ts`, `schemaNavigator.ts`, `utilities.ts`). One of these forced a genuine correctness fix in the process: `Converter.getDocument`'s single loose `Function` callback type had been masking that it's called with a `string` in one branch and a `Document | null` in the other depending on its `asString` argument — `Writer.getDocumentXML` (hardcoded `asString: false`) was consequently typed as if its callback received a string, when it always actually receives a parsed `Document`. Gave `getDocument` proper overloads so each caller gets the precise type for the mode it uses.
- Added `actions/cache` (keyed on the game-assets manifest's sha256) to all four CI jobs that fetch `assets.bin` from R2, and taught `scripts/fetch-game-assets.mjs` to skip the R2 round-trip — and skip requiring the `R2_*` secrets at all — when a cache-restored file already matches the manifest's hash. Previously every one of the 6 matrix-job invocations (`desktop-linux` ×2, `desktop-flatpak`, `desktop-macos`, `desktop-windows` ×2) re-downloaded the same ~63MB+ binary unconditionally. R2 egress is free, so this is purely a wall-clock optimization, and it's cross-run rather than intra-run (parallel jobs within one run can't see each other's not-yet-saved cache entry) — the first run after an asset change still pays for one real download per job, every run after that is a hit until the hash changes again.
- Added a typecheck gate to CI: every workspace now has a `typecheck` script (`tsc --noEmit -p tsconfig.json`), run from the root via `npm run typecheck --workspaces --if-present` in the same job as `lint`. Verified the gate both passes cleanly on the current baseline and actually fails (confirmed exit code + real error surfaced) when a genuine type error is introduced.
- Fixed `cwrc-leafwriter`'s `@src/*` cross-package-alias drift at the root instead of filtering it in CI. `dialogs/settings/project-settings-panel.tsx` imported commons' `ProjectMetadataForm`/`createEmbeddedProjectMetadataIO` by relative path — a published package reaching up into the app — which dragged commons' whole project-metadata subtree, and its `@src/*` alias (which resolves against commons' `src/`, not this package's), into `cwrc-leafwriter`'s isolated `tsc` program. Replaced the direct import with a host-panel registration slot (`dialogs/settings/hostPanels.ts`, mirroring the existing `plugins/pluginExtensions.ts` pattern): commons now registers its `ProjectSettingsPanel` from its own entry point (`registerHostSettingsPanels`, called at module init, with a test guarding that the call isn't accidentally dropped), and the package only renders whatever's registered, never importing the app directly. `globals.d.ts`'s ambient `ProjectMetadataDialogState` type reference — needed for the Electron bridge signature — now points at a new pure-type leaf module (`projectMetadataDialogTypes.ts`, free of runtime imports) instead of `projectMetadataDialogState.ts`'s implementation, so referencing the type no longer pulls the implementation (and its `@src/*` imports) in either. Also closed two real gaps the isolated compile surfaced along the way: `applyMetadataToProjectFiles` didn't guard `window.electronAPI.writeFile` before use (only `listProjectXmlFiles`/`readFile`), and `saveProjectMetadataChanges`'s dirty-tabs warning path called `electronAPI.showNativeMessageBox` without checking it existed. `cwrc-leafwriter`'s isolated `tsc` run is now genuinely 0 errors, not 0-after-filtering — the wrapper script from the typecheck-gate work above was deleted and every workspace's `typecheck` script is the same bare `tsc --noEmit -p tsconfig.json`.
- Removed `prevent_delete.ts`'s file-level `@ts-nocheck` (left in place during the earlier `@ts-ignore`→`@ts-expect-error` sweep as correctness-sensitive delete-key interception logic warranting its own pass). Typed `editor` as `LeafWriterEditor` instead of leaving `editor.writer` unchecked, and closed several genuine null-safety gaps the removal surfaced: `previousElementSibling`/`nextElementSibling` used on a `commonAncestorContainer` narrowed to `Element | CharacterData` (neither exists on generic `Node`); a missing guard for `parentElement` being `null` even when `parentNode` isn't (the non-`Element`-parent case, e.g. after `removeStructureTag` normalizes text); and a `.length` access on a text container narrowed to `Text` only after confirming `nodeType === Node.TEXT_NODE`. Verified clean via `tsc`, `eslint`, `prettier`, and the full test suite (unchanged pass count), then live-tested in the running desktop app against a real tagged document: deleting a tag's full text content is safely absorbed without corrupting the document or crashing, partial in-tag deletion behaves normally, and deleting a tag's last remaining character cleanly removes the now-empty structure tag. No regressions observed.

### Entity display and data

- Dynasty spans can no longer become a person's birth and death dates, from any authority. Nationality-derived years remain what they always were — useful anchors for the Disambiguate date filter — but they are never stored as vitals, never shown as a lifespan on the disambiguation panel, and never minted. The guards that enforce this all key on `metadata.dateSource`, which the Norbert person pack set on none of its 16,050 rows, so every one of them failed open. `filterYearsFromMetadata` now reports `derivedFromDynasty` when the years it returns were computed from a dynasty/nationality span rather than read from the record, and the candidate builder, the mint path, and the backfill cleanup all consult that instead of trusting a label that may be absent. Fixed at source too (see the authority-extraction changelog): Norbert person compile now emits `dateSource: 'nationality'`, so a rebuilt pack is labelled correctly and an unlabelled older pack is still handled. Regression cases are written per source — Norbert unlabelled, CBDB/DILA labelled — rather than only for the one that happened to fail.
- Authority backfill now clears birth/death rows that earlier mints wrote from `index`, `nationality`, or dynasty-derived years, not only the ones a real floruit supersedes. In the test corpus this took Norbert-sourced authority vitals from 10,676 rows / 5,342 entities down to zero on every live person; the rows that remain sit on soft-deleted entities, which the backfill target set excludes by design and which never display. Every distinct year pair cleared was a dynasty span (先秦 −5999/−220, 唐 618–907, 東晉, 西晉, 東漢, 三國, 南齊, 劉宋, 北魏, 梁, 吳, 北周, 北齊) — Norbert's `person` table has no year columns at all, so a Norbert-sourced lifespan is bogus by construction.
- Note when running the headless `apps/desktop/scripts/backfill-entity-sqlite.ts`: pass `--packs` explicitly. It defaults to `~/Library/Application Support/Grognard/authority-assets`, which is the _installed_ pack and can lag the project's own `authority-packs/` — in the test corpus the two diverged (16,050 vs 16,570 rows) and the stale copy resolved only 39 of 250 authority ids. An id the pack cannot resolve yields no enrichment, so the entity is skipped silently and keeps whatever it already had; "the pack does not have this record" currently looks identical to "the pack says nothing is wrong."

## 0.1.0-beta.4

### Tooling

- Fixed two CI breaks on `main`. The typecheck gate failed on one error: `useProjectMenu`'s `kanripo://` deep-link handler passes `initialKrId`/`initialImportScope`/`initialJuan` to `openDialog`, but only the package-side `KanripoImportDialogProps` (`packages/cwrc-leafwriter`) declared them — commons' own `DialogProps`, which is what actually types `openDialog`'s argument, never got the matching interface, so the props the handler had always been sending were unknown to the compiler. Added `KanripoImportDialogProps` to `apps/commons/src/dialogs/type.ts` mirroring the existing `ChineseAssetsDialogProps` pattern. The format-check step was failing separately on 17 files from the Wikisource/Kanripo/Daozang import work; ran the repo's own `prettier . --write`.
- Root-caused `PlaceComparisonMap.test.tsx`, which had been failing as a whole suite in roughly 45% of full runs while passing every time on its own. `jest.config.ts` maps `^maplibre-gl$` to `test/mocks/maplibreGl.ts` (the real package is ESM-only and jest's CJS resolver can't reach it), but the test registered its own instrumented mock with `{ virtual: true }` — and a virtual mock is keyed by the raw request string, bypassing that `moduleNameMapper` resolution. The component's mapped import could therefore bind to the silent stub instead of the test's factory, with which one won depending on module-registry state, so it only misbehaved inside a large run. The stub's `MapLibreMap` constructs perfectly and records nothing, so the symptom was every spy in the test sitting untouched with no error, no warning and nothing pending anywhere — which is why waiting longer could never have fixed it. Dropping `{ virtual: true }` mocks the mapped module and always wins: 12/12 clean Core runs. The stub's own doc comment asserted the assumption that fails here ("an explicit factory takes precedence over this mapping" — true for a normal `jest.mock`, not a virtual one); corrected in place.
- While chasing the above, fixed three assertions in the same suite that were passing vacuously: `expect(mockSetStyle).not.toHaveBeenCalled()` and two `queryByText(...)` null checks ran before the effect's tile-status promise chain had resolved, so they were satisfied by nothing having happened yet rather than by the behaviour under test. Each now waits for that chain's positive outcome first.

### Kanripo import and gaiji

- Added a self-contained Kanripo import plugin (`plugin-kanripo-import`) that no longer depends on a sibling `normalization_zh` checkout on the machine. Mandoku → TEI conversion, DPM variant normalization, and commentary validation all run from vendored Python inside the plugin; the host only sets `GROGNARD_PLUGIN_INSTALL_PATH` when invoking the bridge.
- Bundled Kanripo gaiji data from [kanripo/KR-Gaiji](https://github.com/kanripo/KR-Gaiji): `charlist.org.txt` plus ~5,200 PNGs under `data/gaiji/`, with `npm run download:gaiji` to refresh them. Import resolves `&KRnnnn;` to Unicode or IDS where the charlist allows, and otherwise emits TEI `<g type="kanripo">` / `<graphic url="_gaiji/…">` markup, copying referenced PNGs into `<project>/imported/kanripo/<KR_ID>/_gaiji/`.
- Editor inline display for imported gaiji: document-relative `_gaiji/…` URLs resolve through the open file path to `grognard://local/…`, graphics sized in `em` to sit flush with surrounding text, and CSS for `.lw-kanripo-gaiji` in the visual editor. Graphics refresh when a document loads or re-imports.
- Paste an image from the clipboard (with no accompanying plain text) into an on-disk TEI file to insert a Kanripo-style gaiji: the PNG is saved beside the document in `_gaiji/`, and a `<g type="kanripo">` wrapper is inserted at the caret. Right-click a gaiji graphic to change its height in `em` or replace its PNG.
- Bulk Kanripo import now reloads any already-open tabs for written juan files from disk, not only when a single juan was imported.
- Fixed CI typecheck failures in `utitlities.ts` (correct `fetchResource` import path; `HTMLImageElement` typing for image load callbacks). Added `writeBinaryFile` to the Electron bridge for saving pasted or replaced gaiji PNGs.
- TEI schema merge (v12) now allows `<graphic>` inside `<g type="kanripo">` for Kanripo gaiji (fixes duplicate `@n` in RelaxNG that broke schema compilation in v11), and moves imported Kanripo `<idno>` from `titleStmt` into `sourceDesc/bibl` where TEI permits it. Fixed gaiji height changes in the context menu (inline styles were not clearing on update).
- TEI schema merge (v13) fixes duplicate `@type` on Kanripo `<g type="kanripo">` (v12 still failed RelaxNG compile).
- TEI schema merge (v14) detects and regenerates broken Kanripo `<g>` overrides even when the version marker already matched; File-menu import actions now work during project load, not only after the editor finishes mounting. Fixed Daozang import dialog not opening (commons `useDialog` was missing the `daozangImport` route).
- **Parallel punctuation — tape mode (Wikisource, paste, file):** improved Han overlap for variant-heavy texts; per-character opcode alignment from parallel tape onto the Kanripo body (fixes misplaced punctuation); paragraph reflow inside matched zones — merges spurious Kanripo line `<p>` wraps, splits at `。`/`！`/`？` and blank lines, and skips splits inside `<note type="comm">`; relocates commentary notes stranded at paragraph starts back onto the preceding sentence. Verified on 荀子/勸學篇 (`KR3a0002`).
- **Parallel punctuation — segmented mode (ctext wiki):** `fetch-ctext-parallel.mjs` pulls punctuated ctext wiki chapters; segmented mode merges split commentary notes then matches basetext and `<note type="comm">` separately (李善-style inline commentary). Tape mode remains default for Wikisource and plain sources.
- **Wikisource fetch:** work-index URLs now prefer **chapter pages** (e.g. `荀子/勸學篇`, punctuated) over scanned 四庫全書本 **卷** pages (often unpunctuated); falls back to 卷 listing when no chapter pages exist. Import wizard placeholders and help text updated for chapter-based URLs.
- Headless batch tools: `npm run test:parallel-batch` (coverage + well-formed XML per juan) and `npm run test:wikisource` (MediaWiki fetch unit tests). See `plugin-kanripo-import` README for CLI workflows.
- **Kanripo ↔ Daozang concordance** bundled under `data/concordance/`: … Bridge op `concordance_lookup`.
- **Kanripo import:** when parallel punctuation is selected and the Daozang plugin is enabled, a concordance hit auto-loads the matching bundled 方瞳子 `.txt` as a parallel source (tape mode). New IPC `daozang:readText`; helper `kanripoDaozangParallel.ts`.
- **Kanripo import quality warnings:** after parallel import, per-juan warnings for low overlap, no alignment, high overlap with few punctuation marks copied, and Daozang-specific mismatch (`assess_parallel_quality` in `parallel_punct.py`).
- **Kanripo AI punctuation (v3):** model returns plain punctuated text per segment; scoped fuzzy align + parallel tape transfer (`apply_ai_parallel_segments`); auto paragraph reflow with Kanripo line-length heuristic; prompt `ai-punct-v3`. Import wizard and Tools → AI punctuate use the v3 path; editor selection scoping and bottom-bar progress indicator.
- **Kanripo scoped purge:** purge by Han index range (`han_start`/`han_end`) when a selection is active — AI re-punctuate and Purge punctuation remove marks only in the selected stretch, not whole segments.

### Daozang import

- Added a Daozang import plugin (`plugin-daozang-import`) with a bundled **方瞳子** punctuated UTF-8 corpus (~1,513 texts, ~77 MB): local search index, **File → Import from Daozang…**, and optional install/replace from a local RAR or extracted `道藏_txt` folder.
- Fixed bundled-corpus import when `.txt` files are still GB-family encoded (the converter now decodes legacy bytes the same way as RAR install).
- Daozang search index ids are now unique for Chinese filenames (fixes duplicate React list keys in the import dialog).
- Kanripo import ships a **bundled concordance** to those files (`kanripo_daozang_map.json` in `plugin-kanripo-import`). Import wizard auto-loads a matched Daozang parallel when both plugins are enabled and parallel punctuation is selected.

### Wikisource import

- Built-in **File → Import from Wikisource…** (not a language plugin): inspect a URL, choose among edition trees when more than one exists, fetch wikitext via the MediaWiki API, map zh templates (`header`, `pb`, `〈…〉` notes) to TEI, and write one file per chapter/juan under `imported/wikisource/{workTitle}/`. Wikidata sitelink metadata (Q-id, P50 authors, P4517 Ctext) fills the header; Wikisource `{{header}}` credit is kept as a note.
- Brave/Chromium unpacked extension (`apps/browser-extension`) sends a small native-messaging order; Grognard must be running with a project open. See `docs/wikisource-import.md`.
- Kanripo parallel punctuation now loads the shared Wikisource fetch module from the desktop app (plugin `scripts/wikisource-parallel.mjs` re-exports it).
- Fixed imports from 四庫全書本 and similar zh pages that opened with “not well-formed XML”: strip HTML comments and wrapper tags (`onlyinclude`, `poem`), XML-escape angle brackets in plain text (e.g. `<子部,…>` catalog lines), map `{{SK notes|…}}` to `<note type="comm">`, and validate the wrapped TEI before writing the file.

### Import metadata and authority wiring

- Kanripo, Daozang, and Wikisource TEI headers now put work identifiers in `sourceDesc/biblStruct/monogr` (schema-valid) instead of bare `<idno>` elements directly in `sourceDesc`.
- Work `<title>` and `<author>` elements now carry Wikidata `ref="https://www.wikidata.org/entity/Q…"` when a Q-id is known, so the metadata panel can link authorities instead of showing orphan `n="Q…"` or internal database ids.
- Daozang authors can be enriched with Wikidata, CBDB, and Norbert ids from the SKQS author concordance (when the Kanripo plugin data is installed).
- Kanripo headers now record edition profile, imprint date, and source locator when the catalog provides them; `extent` and work dates sit in `fileDesc`/`profileDesc` where TEI expects them.
- Browser extension on [kanripo.org](https://www.kanripo.org): a URL hash (`#KR…` / `#KR…_NNN`) opens **Import from Kanripo** with the work pre-selected and single-juan vs full-work scope inferred.
- Norbert and Kanripo menu icons for the plugin UI; corpus-work browser rows in the import dialogs.
- Metadata panel reads legacy `author @n="1421"` on older imports as `NORBERT:person-1421`.

### Rewards system

- The first-run portrait picker's head preview now shows a tight, neck-free close-up instead of a small head adrift in mostly-empty space with a neck it didn't need — added a `closeUp` mode to the avatar compositor (`avatarAssets.ts`) that strips the base SVG's `id="neck"` rect and swaps to the unpadded content canvas. The Service Record header and printed certificate, which both need the neck and the overflow-safe padding to line up with the uniform collar, are unaffected — they don't pass `closeUp` and keep the original framing.
- Fixed a race in `AchievementsDialog`'s portrait refresh that could composite a lower-rank weapon into a higher-rank Service Record scene (e.g. a rank-1 rifle showing up in a rank-5 portrait). Every refresh both re-rolls pose/weapon/background off a fast local state read and kicks off a background GitHub-contributions check that can, on its own, cross one or more rank thresholds; if that check resolved after the local pick had already committed, the render used the fresh (higher) rank for the uniform and background but the stale (lower) rank's weapon, since the two are toggled independently in the body compositor. The portrait now tracks which rank its current pose/weapon were rolled for and re-rolls them whenever the GitHub-refresh branch resolves with a different rank.
- Rank 5+ backdrops now actually pair with modern-era weapons. The rule had been written but never took effect: the backdrop key was computed inside a `setBackgroundKey` updater and read on the very next line, and React doesn't run an updater until the following render — so the key was still `null` when the weapon pick needed its rank, `requireRank` came out `undefined` on every single portrait, and the weapon pool was never restricted at all. Pose, backdrop and weapon are now resolved synchronously in `pickPortraitFor`, with the "don't repeat the last one" values tracked in refs instead of read back through updaters.
- Even once that was passing the floor through, it was the backdrop's own rank — and backdrops run to Rank 7 while weapon art stops at tier 5. A tier-6 floor empties `pickWeapon`'s pool, which then silently falls back to the _unrestricted_ one, which is how a Rank 6 desert backdrop ended up holding a flintlock. The rule now lives in one named function (`weaponFloorForBackground`) clamped to `MODERN_ERA_RANK`, so backdrop ranks 5, 6 and 7 all share tier-5 weapons. Earlier-rank backdrops stay unrestricted on purpose: at Rank 6 the pick is 80% current-world / 20% historical, and an officer drawing a Napoleonic scene should still be holding a Napoleonic weapon. A guard test fails the moment tier-6 weapon art is added, as a reminder to raise the constant.

## 0.1.0-beta.5

### CBETA import

- Wired end-to-end **CBETA import** (File → Import from CBETA…): host UI, `cbetaImportXml.ts` TEI wrapper, CBETA P5 schema bundle (`cbeta_p5.rng` / `.sch` + `cbeta.css`), and project bootstrap for CBETA-family targets. Requires the `cbeta-import` plugin from the [plugins](https://github.com/grognard-xml/plugins) repo (Tools → Plugins).
- CBETA import dialog: fixed 720×700 layout (no resize while searching), **Split by section (mulu)** default for TEI-ALL projects (juan for CBETA-schema), plus **Clean import** and **Strip Taishō line breaks** checkboxes. Cross-family import now consumes nested `cb:mulu` into `<head>` (fixes TEI-ALL validation) and maps invalid `@place` on `<p>` to `@rend`. Dialog compacted: split-by dropdown, merged clean-import label, progress while importing/syncing.
- Plugin-side mulu split fixes: omit the split-marker `cb:mulu` from slice bodies (no duplicate `<head>` with the host's section wrapper), fold content-less headings into the next slice, and strip redundant leading `<head>` when it repeats the slice title.

### BDRC import

- Wired **BDRC import** (File → Import from BDRC… and browser extension): host UI, `bdrcImportXml.ts`, and plugin bridge. Requires the `bdrc-import` plugin from the [plugins](https://github.com/grognard-xml/plugins) repo.

### Browser extension (corpus import)

- **Chrome / Brave / Edge / Firefox** extension for one-click import from Wikisource, Kanripo, and BDRC. Native-messaging host registration on **macOS, Linux, and Windows** (registry + batch launcher on Windows; Firefox gecko id supported).
- Release zips (`grognard-browser-extension-chromium-*`, `grognard-browser-extension-firefox-*`) built by `npm run package:browser-extension` and attached to the same GitHub release as the desktop installers. Step-by-step install instructions in [readme.md](readme.md#browser-extension-corpus-import).

### Import metadata and source description

- Expanded `sourceDescription` for the metadata panel: structured work title, authors with `ref`/`key`, work dates (`when` / `notBefore`–`notAfter`), edition, edition-year ranges, and transcription source; legacy `sourceDesc/p` free text migrates on apply.
- Import headers (Kanripo, Daozang, Wikisource, BDRC, CBETA) aligned with the same `sourceDesc/biblStruct` patterns; CBETA canon labels via `cbetaCanons.ts`.

### Project and UI

- **Recent projects** menu (File → Recent Projects), capped at 10 entries with LRU eviction and cleanup of missing paths on failed open.
- **Date ranges for edition year** in the metadata panel (edition `imprint/date` with `notBefore`/`notAfter`).
- Created `<ab>` for Tibetan texts without paragraphs as the basic unit of translation. It is still unclear how this should be articulated with paragraphs.

### Fixed

- The translation tab only loaded configured languages when a project was first opened, so saving English (or any target language) in Project settings left the Translation panel showing “no languages configured” until the project was closed and reopened. It now listens for the `grognard-project-config-saved` event and reloads `schema/translation-settings.json` immediately after a successful save.
- Project settings had no guard against navigating away with unsaved edits — easy to miss because Save is separate from Add. The form now tracks a dirty snapshot and warns before leaving the Project tab, closing the settings dialog, or cancelling the native project-settings window.
- Project settings save path fixed so schema and translation configuration persist reliably across sessions.

## 0.1.0-beta.6

### Fixed

- **Entity database boot order on a new machine** — the app created the database _folder_ early but not `entities.sqlite`, so cross-device sync, cloud backup, and the database viewer all failed until a project was opened. The main process now scaffolds the default central database at startup; sync and backup resolve the live file before running.
- **Central database viewer without a project** — browsing your personal (central) entity database no longer requires an open project.
- **After R2 restore** — restored data appears in the database viewer immediately (main notifies renderers; no restart required for the viewer).
- **R2 backup includes achievements** — each entity snapshot now uploads a paired `achievements-…json.gz` sidecar when `achievements.json` exists locally; restore swaps both in (older snapshots without a sidecar still restore the database only).
- **Sync / backup settings** — clearer messages when sync is skipped (`no-database`, `disabled`, etc.); “Sync now” requires automatic sync to be enabled and saved.
- **AI API “Always on”** (`Settings → AI API → Toujours actif`) only updated local form state and was not written to disk until **Establish connection** — unchecking it snapped back to checked on return, and Disambiguate kept the per-run AI toggle disabled. The checkbox now persists immediately via `setAiApiSettings`; `projectPrefs.setAiApiSettings` merges partial updates instead of replacing the whole record.
- **Disambiguate with AI curation** blocked the candidate list until the LLM pass finished. Authority candidates now appear as soon as lookup completes (including instant replay from the per-surface pending cache); AI ranking runs in the background and updates selections/rationales when done, with cached AI ranks applied without a spinner.

## 0.1.0-beta.8

### Entity database cloud backup

- **Cloud backup** (Settings → Profil → Cloud backup): the entity database is snapshotted to a private Cloudflare R2 bucket on a timer and once more on quit — a consistent, gzipped, integrity-checked copy each time (`VACUUM INTO` over a read-only connection, safe while the app holds the file open). Snapshots are pruned on a keep-recent + keep-daily schedule. Restore downloads the newest (or a chosen) snapshot, verifies its checksum and integrity, moves the current database aside, and swaps it in. Credentials are held encrypted via Electron `safeStorage`; a startup integrity check surfaces a corrupt database. Setup: [docs/entity-db-cloud-backup-setup.md](docs/entity-db-cloud-backup-setup.md).
- Keep the live `entities.sqlite` on a local disk, not in a synced folder — file-sync clients race SQLite's `-wal`/`-shm` and corrupt it. The backup (and cross-device sync, below) are the durable answer to moving data between machines.

### Cross-device entity sync

- **Cross-device sync** (Settings → Profil → Cross-device sync): the entity database can stay in step across machines through a Cloudflare Worker over D1 (`workers/entity-sync/`). Server-authoritative per-entity revisions; the client tracks a dirty set, pulls changes past a cursor, applies the clean ones, and queues genuine conflicts — populating `sync_state` / `sync_conflicts`, which the schema had reserved from the start. Auto-sync runs on launch and on a timer, single-flight, with a per-request timeout and a run watchdog so a stalled network cannot wedge it. First full sync of the ~57k-entity authority file verified end-to-end.
- **Inline conflict resolution** in the sync panel: per entity, Keep mine / Keep theirs with both TEI snapshots shown. Keeping local re-pushes against the server's revision; keeping remote applies the server snapshot.
- The sync **wire contract is a versioned spec** ([docs/entity-sync-protocol.md](docs/entity-sync-protocol.md)) with an implementation-independent conformance suite, so the server is not tied to Cloudflare — a Node/Postgres service on other infrastructure can implement the same contract.
- **Pluggable authentication** for sync: GitHub (default, reuses the leaderboard sign-in) or a pasted bearer token (encrypted at rest). An OpenID Connect device flow is stubbed for a future non-Cloudflare / huma-num server.
- **Free-tier write limits.** A first full sync of a large authority file exceeds D1's free plan (100k row-writes/day, and each stored entity costs ~2 index rows). Handled three ways: (1) the Worker returns `429 { quota: true }` when D1 refuses a write for quota, and the client stops the push cleanly — keeping whatever landed, holding the rest as still-dirty, and skipping automatic runs for ~1 h (a manual **Sync now** still tries); (2) migration `0003` rebuilds `central_entities` `WITHOUT ROWID`, one fewer index write per row; (3) `apps/desktop/scripts/generate-entity-sync-seed.mjs` emits `seed-NNN.sql` from a local `entities.sqlite` to bulk-import into D1 with `wrangler d1 import --file` (spread over days if needed), after which **Sync now** reconciles every row locally with no further writes.
- **Pull fast-path.** When a pulled change's content hash already matches the local entity, the client records the mapping and skips the import/replace round-trip — makes the post-seed adoption cheap and speeds every routine drain-pull.

### Functionality

- **Apply source profile to folder** — File metadata → Source profile now has an **Apply to folder** button next to **Apply**, stamping the selected profile onto every TEI file in the same folder (each file keeps its own transcription source note). Warns when open files in that folder have unsaved edits.

### Schema

- **`<dynasty>` inside `<nobleTitle>`.** The merged TEI grammar now permits a `<dynasty>` child in `<nobleTitle>`, alongside `<placeName>`, `<roleName>` and `<persName>`. `dynasty` is not a TEI element, so it is defined as an Grognard extension (`grognard.dynasty`, text plus `model.global`) in the same place as `nobleTitle` and `personWrapper`. `SANMIAO_MERGE_VERSION` is bumped to 15, so projects carrying an older generated wrapper regenerate it on open.
- **`<nobleTitle>` accepts the attributes the tagger writes.** `nobleTitle` is an Grognard element too — TEI defines no such element — so it carried no attribute declarations at all, while auto-tagging writes `@dynasty`, `@ref`, `@resp`, `@source` and `@when` onto it. Every auto-tagged noble title carrying one of those failed validation. The define now pulls in `att.global.attributes` (`@resp`, `@source`), `att.personal.attributes` (`@ref`, `@key`) and `att.datable.attributes` (`@when`), and declares `@dynasty` itself; unknown attributes are still rejected. `<dynasty>` gets `att.global.attributes` for the same reason.

### Fixed

- **File metadata authority links** — linking a book title (or author) to an authority in the File metadata panel did not stay visibly linked the way KRP, CBETA, and BDRC imports do. The panel re-read the XML on every editor buffer update and wiped in-progress `ref`/`key` state before the debounced save; `EntityLookupField` also omitted the minted entity `key` after linking. Reload from XML now happens only when opening a different file, and title/author fields receive the full persisted link (`ref` + `key`) once authority lookup finishes.
- Localised dates in the desktop settings panels rendered `&#x2F;` instead of `/` — i18next was HTML-escaping interpolated values that React then rendered as literal entities. Turned off i18next's redundant `escapeValue` for the editor package's instance (React already escapes every rendered node).
- **A keychain prompt could hang the whole app at startup, and it was reported as a server failure.** The backup and sync timers ran from `app.whenReady()`, and both read credentials through Electron `safeStorage` — a synchronous call that blocks the main process while the OS shows its keychain dialog. If that dialog could not be answered (a macOS login keychain out of step with the account password, for one), the bundled Commons server was never even forked, and the app announced "Could not start the bundled LEAF-Writer server." Those timers now start from the main window's `did-finish-load`, so a keychain prompt can at worst block a window that is already on screen.
- **The packaged app assumed its bundled server had started.** `startCommonsServer` resolved on a fixed 2-second timer, or on the substring `listening` appearing in the child's stdout. Neither is a readiness check: Node emits `listening` and _then_ `EADDRINUSE` when a dual-stack bind half-fails, so a server that was already dying reported success and the app loaded a URL into a corpse. Startup now polls the server's own URL, races that against the child exiting, and puts the child's stderr into the failure dialog instead of a generic message.
- **A busy plugin-API port took the entire server down.** The HTTPS listener for the Word add-in (port 3848) had no `error` handler, so an `EADDRINUSE` there was thrown and killed the process serving the whole application — a dev server or a second instance was enough. It now logs that the add-in API is unavailable and leaves the app running. The main listener keeps failing hard, as it should, but reports the reason in one readable line.
- **Cloud backup no longer fails silently when its credentials cannot be unlocked.** A dismissed keychain prompt made `readBackupConfig()` throw, which was swallowed, leaving automatic backups switched off behind a settings panel that looked simply unconfigured. The status view now distinguishes "never configured" from "stored but locked", and the panel shows an error with a **Retry** that re-runs the decrypt — which is what asks the OS again.

## 0.1.0-beta.9

### Translation pane

- **Mention-faithful entity rendering (LJBtero).** Each keyed source span now gets its own manifest row (duplicate entity keys allowed). AI blinding uses `{{mention:N}}` (+ `{{holding:N}}` / `{{as:N}}` for offices); the model receives only `{ index, kind }`. After translation, `substituteMentionPlaceholders` renders atomic chips from the as-written surface and resolved role — courtesy names (e.g. 景撝), partial given names (e.g. 廓), and places/offices as written — not the canonical DB short form. Western targets show romanization + Chinese + dates on first **file-wide** mention; later mentions shorten. CJK targets (`zh`, `ja`, `ko`, `lzh`) show characters only (no romanization), with CJK life-date typography on first mention.
- **Brackets policy** for partial kinship names (`never` / `first-mention-only` / `always`) in Translation policy settings — Western `[Cai] Kuo` vs `Kuo`; CJK `（蔡）廓` when allowed.
- Same mention renderer for **AI substitute**, **toolbar insert**, and **autocomplete** (one manifest row per source span in the insert menu and autocomplete popup).
- AI system prompt and payload migrated from `{{entity:KEY}}` to `{{mention:N}}`.
- **OpenCC script conversion** (lazy-loaded `opencc-js`): Traditional → Simplified for `zh-Hans` (`t2s`) and Traditional → shinjitai for `ja` (`t2jp`) on entity chip surfaces. Offered in the Chinese project resources dialog; installed automatically with the Japan authority pack. Not loaded for users who skip those assets.
- **Generate translation** status message now clears when switching source/translation files (and auto-dismisses after success).
- While AI translation runs, the active card shows a grey overlay with spinner and is non-editable until the run finishes.

### Document import (2026-09-02)

- **Import report and schema validation.** After File → Import documents, a per-file report dialog lists source → output, paragraph block count, RelaxNG validation status, and foreign `@key` demotions. Schema validation runs in the existing validator worker against the project RNG (when available); well-formedness-only checks remain a fallback when the worker or schema is unavailable.

### Mention rendering fixes (2026-09-02)

- **Romanization source language.** Project source language (`zh`, etc.) is exposed on the translation tab and passed into mention romanization; when missing, pinyin falls back via `zh` and stored DB Latin names. Fixes duplicated Chinese (`濟陽 濟陽`) when the target language was mistaken for the source language.
- **Person name parts.** All person-name surfaces (family, given, zi, hao, dharma, posthumous, partial given) romanize as **one concatenated word, one capital** — e.g. 興宗 → `Xingzong`, 景撝 → `Jinghui` (not `Xing Zong` / `Jing Hui`).
- **Alternate name forms keep Chinese.** Courtesy, dharma, and partial-given mentions always append source characters even when they are the second chip for the same person key in a unit (e.g. `Jinghui 景撝` after `Cai Yue 蔡約`).
- **Offices with a gloss.** Keyed `{{as:N}}` / `{{holding:N}}` / `{{mention:N}}` office chips default to **translation only** when a vernacular gloss exists (e.g. `Minister of Sacrifices`); romanization + Chinese only when there is no gloss or the mention forces romanization-first.
- **Office placeholder substitution.** Fixed regex so `{{as:N}}` and `{{holding:N}}` tokens from the AI are replaced with entity chips (previously only `{{mention:N}}` matched, leaving raw `{{as:15}}` in output).

### Auto-tagging — milestone projection (Phases A–E)

CBETA and similar texts often split a running string across milestones, e.g. `《般舟三<lb/>昧》` — two text nodes, neither containing the full title. The old tag bomb scanned each text node separately and missed these spans unless you stripped `<lb>` on import.

- **Phase A — projection index** (`projectionIndex.ts`): builds a flat search string from body text, bridging empty `<lb>`, `<pb>`, `<anchor>`, and `<gap>`; excludes `<sic>` / `<surplus>` (corr-only reading, shared with `hiddenChoiceText.ts`); maps every projection character back to a DOM text node + raw offset.
- **Phase B — projection matcher** (`dictionaryTagProjection`): one `MultiStringMatcher` scan of projection text instead of per-node loops; cross-node spans set `anchor.endXpath` / `anchor.endOffset` for apply. Parity with the legacy matcher on plain TEI without milestones.
- **Phase C — projection apply** (`projectionApply.ts`, `wrapProjectionRange`): wraps a contiguous sibling run from start through end text boundaries, preserving infrastructure nodes inside the tag — e.g. `<title>般舟三<lb/>昧</title>`. Inside `<choice>`, wraps the `<corr>` branch only and leaves `<sic>` untouched. Schema and user-rule checks run on the parent of the wrapped run.
- **Phase E — settings & UX:** project setting **Match across line and page breaks** (Settings → Project). CBETA import dialog: when **Strip Taishō line breaks** is unchecked, a note explains the choice between enabling that setting or stripping `<lb>` at import (link opens Settings → Project).
- **Visual-mode tag bomb** now reads the stored file snapshot (not the WYSIWYG export) when matching, so empty `<pb>` / `<lb>` milestones survive between characters — e.g. `丹<pb n="663"/>陽` can match authority entry `丹陽` even though the visual editor export often omits the milestone between text nodes.
- **Review filter** for cross-node projection hits (`endXpath` set) resolves document spans by xpath instead of occurrence counting on the full-document index, so a header mention of the same surface no longer mis-locates body matches split by milestones.
- **Deferred:** Phase D (AI suggest + Sanmiao date apply on the same projection locators) — intentionally not wired yet.
- Planning: [`docs/autotagging-milestone-projection-planning.md`](docs/autotagging-milestone-projection-planning.md).

### Entity display and data

- Entity fields persist `data-mention-surface` and `data-mention-role` alongside the display recipe.
- `nameRole` from SQLite is threaded through entity summaries for mention role resolution.

### UI and settings

- **LanguageTool: managed Java on macOS and Windows.** When Java 17+ is missing or too old, Settings → AI → LanguageTool offers **Download Java for LanguageTool** — a pinned Temurin 17 JRE (~40 MB) into app user data, checksum-verified like the managed LanguageTool install. `probeJava` checks the Grognard-managed runtime before system `JAVA_HOME` / PATH; a **Refresh** button re-probes after a manual Temurin or Homebrew install. Linux still requires Java installed separately.
- **Match across line and page breaks** (Settings → Project): per-project toggle for the milestone-aware tag bomb. When enabled, authority packs, project crawl tags, and imported lists match on a flat projection of body text that bridges empty `<lb>`, `<pb>`, empty `<anchor>`, and `<gap>` — and apply wraps the DOM run with those milestones preserved inside the tag. Default **off**. Stored in `jean-baptiste.project.json` as `autoTaggingAuthority.matchAcrossLineBreaks`. Also available under Settings → Interface → Behaviour.
- **Project settings now persist reliably.** Toggles that patch `jean-baptiste.project.json` (match across line/page breaks, show pack string counts, authority/disambiguation/validation prefs, name-type policy, sync-to-central) wrote to disk but the in-memory project config and settings caches were not refreshed; the cache was also cleared on every tab switch, so values appeared to revert immediately. A shared `persistProjectConfigPatch` helper now applies the returned bundle to Overmind and the desktop bridge; caches reset only when switching projects.
- **Disambiguation place-proximity radius** (`disambiguation.placeProximityKm`) is no longer stripped when the project file is reloaded — the normalizer now keeps it.
- Translation policy panel: **brackets policy** control; language buckets extended with **zh** / **ja** / **ko** (CJK date typography defaults). Per-mention overrides (brackets, title order, show/hide parts) via the entity format popup on a chip in the translation pane.
- Chinese project resources dialog: new **Script conversion (OpenCC)** checkbox.

### Known gaps

- **Noble titles (`<nobleTitle>`).** Still flattened to plain text for the AI to translate freely — no entity chips, pinyin, or character suffix on restore (e.g. “Zhenyang Princess” stays plain prose). Composite fief + rank rendering is not yet wired into the mention pipeline.
- **Milestone projection (Phase D).** AI suggest and Sanmiao date apply still use single-node locators; spans split by `<lb>` / `<pb>` are not yet handled there.

### Documentation

- Design note [`docs/mention-entity-rendering-planning.md`](docs/mention-entity-rendering-planning.md); smoke-test checklist §10d for mention manifest + CJK cases.
- Milestone-aware auto-tagging planning and acceptance cases: [`docs/autotagging-milestone-projection-planning.md`](docs/autotagging-milestone-projection-planning.md).

## 0.1.0-beta.10

### BDRC import (2026-09-03)

- Fixed OpenPecha-batch volumes reporting "no downloadable transcription" when they in fact have real `Etext_base` metadata — just under the bare `UT<n>_I<ig>` id, not the `_0000`-suffixed paginated id `veToUt` always derives. `fetchEtextBase` now retries the bare id before giving up, and the subsequent chunk fetch follows whichever id actually resolved. Known gap: the OpenPecha batch this was found on (`bdr:IE0OPIAC23BB41`) still has no queryable text in PDI's `chunkContext` even once the metadata resolves — its content lives only in the linked GitHub repo (Openpecha-Data), which this importer does not fetch.

### Wikisource import (2026-09-03)

- `{{header}}` extraction now runs for every wiki locale, not just `zh` — non-`zh` imports previously only stripped it with a naive `{{[^}]*}}` regex that couldn't handle a nested template inside a field (e.g. `title={{xx-larger|…}}`), leaking the rest of the header's arguments into the body as literal text. Header field values are now resolved to plain text (templates unwrapped, link display text taken) before being embedded as a citation string, rather than carrying raw wikitext markup.
- New: expand ProofreadPage `<pages index=… from=… to=… fromsection=… tosection=…/>` transclusion tags by fetching the named `Page:` range and stitching it back together with `<pb>` milestones. Some Wikisources — including bo-language works hosted on the shared `wikisource.org` — hold no prose on the work page itself, only this tag; importing such a page previously produced nothing but header scaffolding.
- Presentational HTML tags (`<big>`, `<small>`, `<center>`, `<b>`, etc.) are unwrapped instead of showing up as escaped literal text in the body.
- `[[Category:…]]` links are dropped instead of rendering as a stray paragraph.
- Non-CBETA `sourceDesc` now wraps bibliographic facts in a single `<bibl>`, matching the CBETA branch and every other importer, instead of mixing `<p>` prose with bare `<idno>`/`<note>` siblings directly under `<sourceDesc>` — invalid there, and silently orphaned by the Source Description panel's `biblStruct` rewrite, which only recognizes notes nested inside `<bibl>`/`<biblStruct>`.

### Auto-tagging — Tibetan (2026-09-04)

- **String matcher no longer misses names before a shad.** Authority / dictionary / imported-list patterns are run through the same normalization the document search text gets (NFC everywhere; for Tibetan also fold the non-breaking tsheg U+0F0C → U+0F0B and drop a terminal tsheg / shad). A pack headword stored as `བཀྲ་ཤིས།` now matches the running-text form `བཀྲ་ཤིས`. Applied in `dictionary.ts` `buildTagsByString` and `seed.ts` `addCandidateToSeedIndex` (pattern and lookup key kept in sync), so it covers already-installed packs and user-imported CSV dictionaries as well as freshly compiled packs.
- **Mid-syllable false positives dropped.** Because Tibetan is written with no word spacing, a bare substring matcher would tag `རྒྱ` inside `རྒྱལ`. `dictionaryTag` / `dictionaryTagProjection` now reject a Tibetan match unless each end abuts a tsheg, a shad, whitespace, a string edge, or the a-chung `འ` that begins a fused genitive/agentive particle. Non-Tibetan patterns are unaffected.
- **LLM surface matching tolerates an edge tsheg.** When an AI-suggested surface fails an exact match in a Tibetan project, `findOccurrenceMatch` retries with U+0F0C folded and a leading/trailing tsheg / shad trimmed, and anchors the trimmed span. The model routinely returns a mention with or without its boundary tsheg while the source follows the "drop the tsheg before a shad, keep it after ང" rule. Off for CJK.
- **`buildSearchText`: Tibetan whitespace is collapsed, never deleted** — even under the `'ignore'` policy every project currently uses. A real space in Tibetan source (after a shad, in modern prose, from OCR) is a separator; deleting it fused two syllables into a non-word that could mis-match. The non-breaking tsheg U+0F0C is also folded to U+0F0B in the search text. A Tibetan node with no whitespace and no U+0F0C is byte-identical to before, so its hash — and existing anchors — are unaffected; other Tibetan nodes re-resolve once via the normal edited-document path (Tier 2/3), no data loss. Mapping such a space to a tsheg so the matcher can cross it is deliberately **not** done yet.
- **Prompt guidance for Tibetan.** `preamble.txt` tells the model that the tsheg separates syllables, not words: keep interior tshegs in the surface, never split a mention on one, and never include a leading/trailing tsheg or a shad. Bumps `suggest.v3 → v4`, `audit-clean.v2 → v3`, `audit-add.v1 → v2` (invalidates the LLM response cache).
- **Name-type policy** (`nameTypeTaggingPolicy.ts`): the `art` phase-1 length gate rises to 4 code points for `bo` projects, since one Tibetan syllable is 2–3 letters plus its tsheg and the default of 3 waved every single syllable through.
- Authority-pack data side (terminal shad stripped from `searchStrings`, bundle rebuilt) is in the authority-extraction changelog.

## v0.1.0-beta.11

### BDRC as an authority (2026-09-03)

- **Disambiguation badges and links.** Candidates that already carry a BDRC id — typically Wikidata P2477 on the Tibetan Wikidata packs — show a BDRC badge (BUDA's own favicon) and open the stable record page `https://library.bdrc.io/show/bdr:{ID}`. The `?s=` query on copied BUDA URLs is search-session state and is stripped. Linked-data form is `https://purl.bdrc.io/resource/{ID}`. This does not depend on the internal BDRC person/place dump.
- **Lookup settings.** BDRC is now its own activatable authority (person / place / org). Search by BDRC id (`P…`, `G…`, `bdr:…`, or a BUDA/PDI URL) against the Wikidata `*-bo` packs' `crosswalk.bdrc`. Name search only returns rows Wikidata already links to BDRC. No scrape of library.bdrc.io; the private BDRC CSVs remain an optional extra name list, not a requirement for these ids. Settings → Authorities warns that BDRC is closed and forbids scraping, so access is via Wikidata. Badges come from Wikidata P2477 on the Q-ids already on screen (and from the small `wikidata-bdrc-concordance` sidecar when it is installed), not from scanning the full Tibetan Wikidata packs.
- **Chinese texts on BUDA** overlap the Chinese Buddhist canon with CBETA/SAT at the _work_ level (especially Taishō) but are not a substitute for CBETA XML — not pursued further for import.
- **Native-script labels.** Lookup and Disambiguate prefer the project's script as the primary name when Wikidata (or a pack) has it: Tibetan uchen with Wylie as romanization (not the English transcription); Chinese, Japanese, and Korean Han/kana/Hangul the same way. Transliteration appears on the line below only when the row has no description or dates. VIAF-only hits now also take the vernacular heading from the VIAF cluster JSON (`bo`, `zh`, `ja`, …) instead of the Latin form LINCS reconcile returns.
- **VIAF native language (fix).** Cluster JSON is fetched in the desktop main process (the renderer was blocked by CORS/Cloudflare), and only _name_ fields (`mainHeadings` / `x400`) are used — not book titles. When several Tibetan/Chinese forms exist, we pick the one that matches the Latin preferred heading (e.g. `སྨོན་ལམ་དཔལ` for VIAF 156162422732732460008, `ཀརྨ༌སྨོན༌ལམ` for 50659832).

### Find and Replace (2026-09-04)

- **Find query now persists across sessions.** The match-case and regex toggles already stuck around; the typed query itself reset to empty every time the panel remounted. It's now saved to local storage on every change and restored on mount, like the other sticky sidebar prefs. (Closes #42.)

## v0.1.0-beta.13

- **Disambiguate: DILA place dates (備註/朝代) now actually load.** The background scrape that fills in a DILA place candidate's date range and dynasty was fetching `place/?fromInner=<id>` — an empty frameset shell — instead of `place/search.php?code=<id>`, the frame that actually holds the `wiki_Class_id`/`wiki_Dynasty` fields. Every scrape silently came back empty, and because an empty result was still cached for 180 days, no amount of clicking refresh in the disambiguation panel would recover it. Fixed the URL, and an empty scrape (no 備註, no 朝代) is no longer cached, so a lookup that starts failing again won't stay poisoned. Purged the stale empty cache entries already on disk for the two live test projects.
- **Database viewer: dropped the redundant "(central)" label in synced projects.** The sidebar database list showed `(central)` on every single row once a project synced to a central database, since the per-row project key it falls back on only ever exists for entities that also carry a local, non-synced identity. The label (and its copy-id button) is now hidden for a row when the project is synced and that row has no project-local key, instead of printing the same word on every entity in the list.
- **Disambiguate: Central badge instead of no badge in synced projects.** Candidates from the user's own entity database used to lose their Local/Central provenance badge entirely once a project synced to central (same rationale as the database-viewer fix above — no Local/Central split to show). That collapsed to nothing, rather than to the one label that's still true: the candidate is from the user's own database. Own-database provenance now always shows as a single "Central" badge when synced; unsynced projects keep the existing Local/Central split unchanged.
- **Norbert: generalized person-wrapper markup beyond noble titles alone.** `<name type="personWrapper">` now recognizes a canonical child order — `nationality → roleName → nobleTitle → placeName → persName`, all optional except `persName`, same-slot repeats allowed, at least one non-`persName` component required — instead of being noble-title-specific. Applies to both the manual "Group and Clean" cleanup pass and the suggestion-level auto-tagging pipeline.
- **Norbert: front-loaded, atomic person-wrapper review during auto-tagging.** Fully contiguous, canonically-ordered pending tag suggestions (e.g. a role + a noble title + a name in a row, with no gaps) are now grouped into a single wrapper-candidate suggestion the user reviews and applies as one atomic unit, ahead of ordinary tag-category review — accepting or rejecting the whole wrapper accepts or returns all its member tags together, with a single undo step.
- **Norbert: enriched compiled asset-pack data for person wrappers**, generating given-name-only and surname+given-name forms as separate lookup records, plus 太子/皇太子 bare-rank forms and 太后/太妃 consort surname+氏 forms, matching the richness of the original Python prototype's combination lookups (real compiled data: 1,165 → 3,813 wrapper records).
- **Norbert: automatic disambiguation from harvested project data.** Person wrappers accepted in a project are now harvested into a per-project fact log (`.grognard/wrapper-facts.jsonl`) of confirmed dynasty/title/place/name combinations, consulted before falling back to the compiled Norbert pack — a combination that's uniquely resolved once in a project auto-resolves everywhere else it recurs, without waiting for a global pack rebuild. Auto-keyed wrappers now also get their structured facts written into the resolved entity's own SQLite record immediately, matching what manually accepting a Disambiguate candidate already did.
- **Norbert: bare noble-title disambiguation.** A title mentioned with no name attached at all (e.g. 建安王薨, or a `<nobleTitle>` produced directly by tag-bombing with no adjacent `<persName>`) is now wrapped with an empty, keyless identity `persName` and fed into Disambiguate as a relaxed fief+role candidate list — instead of being left as raw, unreviewable markup. This runs automatically as part of the normal document scan whenever Disambiguate opens or refreshes; it no longer depends on manually running "Group and Clean" from the toolbar.
- **Fixed a live crash** (`NOT NULL constraint failed: person_titles.role_name`) when a wrapper's noble-title data — including the new bare-title case — reconciled into SQLite with a fief or role left empty; the desktop repository was coercing the empty side to `NULL` against a `NOT NULL` column instead of storing the empty string.
- **Disambiguate: fixed a false "disambiguate the inner person name first" warning** on a bare-title wrapper. That warning is meant for a wrapper whose inner `persName` has a real, unresolved name; a bare title's identity `persName` is deliberately empty by design, so the wrapper should resolve directly against its fief+role candidate list instead of being blocked.
- **Fixed the toolbar's Disambiguate button locking up the review panel.** Clicking it while disambiguate mode was already active unconditionally dismissed and immediately restarted the review pane, leaving the panel gone and the flanking dock panels stuck unable to expand. The button now does nothing if disambiguate mode is already active.
- **New generic entity kind: `thing`.** Alongside person/place/org/work/office, anything else — a philosophical concept, a medicinal plant, a bibliographic category — can now be tagged as `<rs type="...">`, the schema's one remaining general-purpose tag. Enter-key tagging, mint-time authority lookup, the database viewer, and Wikidata disambiguation (via a new exclusion filter, since `thing` has no positive Wikidata root set to query against) all support it exactly like the other five kinds.
- **User-defined thing sub-types.** A per-project "custom thing types" panel (Project Settings) lets a user define their own sub-categories — e.g. `philosophical_concept` → "Philosophical concept" — each with a validated slug id. Sub-types show as distinct, individually labeled options in the Enter-key tag popup, are captured at mint time into the entity's SQLite record, and can be filtered on in both the sidebar Database tab and the Database Window — both of which now also show the sub-type on the entity card itself.
- **Tag-bomb (bulk auto-tagging) now covers thing sub-types.** Four new packs — PEDB things, CEDB things, Project tags: things, Imported list: things — join the existing person/place/work/office/org quintets. A `thing` candidate's sub-type carries through to the applied `<rs type="...">` attribute; the review panel shows a human-readable `<rs type="Philosophical concept">` chip instead of a bare `<rs>`, and its tag filter offers each sub-type as its own option so same-surface, different-subtype collisions stay distinguishable. Project-crawl (`project-things`) deliberately ships with a generic, untyped `<rs>` fallback rather than trying to recover sub-type identity from already-tagged mentions — fix those up via Lookup afterward.
- **Central sync (D1) now carries `thing` entities.** Previously `thing` entities were pushed nowhere — `entitySync.ts` explicitly skipped them, and the Worker/D1 schema would have rejected them regardless. The client's sync type, the Worker's protocol validator, and the D1 `central_entities.kind` CHECK constraint are all updated; the live migration ran without touching any of the existing synced rows.
- **Fixed a latent cross-device sync bug for `office` entities.** Pulling a remote `office` entity onto another device silently failed to apply: the wrapper used to re-import a pulled entity locally shares its element (`<listOrg>`) with `org`, distinguished only by a `type="offices"` attribute the wrapper was never setting, so the entity came back in as `org` and was dropped by the kind-mismatch guard on the write side. Fixed alongside the `thing` sync wiring, since it's the same three-line map.

## v0.1.1-beta.1

### Complete refactor

- Product name changed to Grognard. All branding and URLs updated.

### Plugins

- **Installed plugins now update themselves in the background.** The 4-hour
  companion-update poll (same cadence as the app and authority-pack updaters)
  previously only _counted_ outdated plugins and raised a "Plugin updates
  available" notification; the user then had to open the Plugins panel and
  reinstall each one by hand. It now downloads and installs the newer version
  in place — sha256-verified against the registry, same path the manual
  install used — for every plugin the user already has installed, and shows a
  "Plugins updated" notification afterward. Per-project enable state is keyed
  by plugin id, so a plugin stays enabled wherever it was enabled. Bundled
  contributions (authority packs, Python runtime) and manifest-derived UI
  (tools menu, auto-tagging producers) refresh immediately; an already-running
  plugin's JavaScript entry module picks up the new code on the next app
  start. Auto-update never _adds_ a plugin the user has not chosen to install.
  The manual "Look for Updates" path still works as a fallback.
- **Kanripo import: punctuate from a whole folder of reference-source files,
  not just one hand-picked file per juan.** Parallel punctuation previously
  required either a preset crosswalk source or manually adding one file/paste
  per juan; a folder of reference files (e.g. a ctext.org download) whose
  file boundaries don't line up with juan boundaries had no way in. A new
  "Add reference folder (auto-align)" option splits both sides into
  paragraphs, matches them by content (bigram-indexed containment scoring,
  not filename), and shows a summary — paragraphs matched, juan with no
  matching source content at all — before you confirm and import. Punctuation
  is then inserted per matched paragraph at its own known position rather
  than via a single reassembled excerpt per juan, which also required
  splitting Kanripo `<p>` paragraphs at internal citation boundaries (an
  ideographic space separating several citations glued into one page-line
  paragraph) so each citation gets matched and punctuated independently.

### Packaging

- **The standalone Linux `.deb` now onboards the apt repository.** Installing
  the `.deb` previously left the machine with no update channel at all — the
  in-app updater is macOS/Windows only, and nothing pointed apt at the signed
  repo published to GitHub Pages. The package now ships the repository signing
  key and runs a `postinst` (`deb.afterInstall`) that, on first install,
  installs the key to `/usr/share/keyrings/grognard.asc` and writes an
  arch-pinned `signed-by` entry to `/etc/apt/sources.list.d/grognard.list`, so
  `apt upgrade` keeps Grognard current. It never overwrites an existing
  sources entry and honours `repo_add_once="false"` in `/etc/default/grognard`;
  a matching `postrm` removes both files on `apt purge` (a plain `apt remove`
  leaves the repo in place). The Flatpak, macOS, and Windows builds are
  unaffected.
- **Updated privacy policy page**

### Fixed

- **A fresh, unconfigured install no longer touches the OS keychain at
  startup.** The cloud-backup status check (`entityDbBackup:getStatus`) runs
  on every app launch regardless of whether backup has ever been set up, and
  it called Electron `safeStorage.isEncryptionAvailable()` unconditionally
  before even checking whether a backup config had been saved. `safeStorage`
  now stays untouched until a backup config file actually exists on disk —
  cross-device sync and the Turso PEDB token store were already gated this
  way, only the backup status read was not.
- **Punctuation coverage bars were silently under-reporting almost
  everywhere.** `segment_is_adequately_punctuated` (Python) and
  `punctPer100Han` (TS) computed punctuation density from a segment's
  Han-only text, which by construction never contains a punctuation mark —
  so the density check could never pass for any run of 20+ characters,
  regardless of how well it was actually punctuated. This affected every
  coverage bar in the Kanripo import/punctuate dialogs and the AI gap-fill
  feature's "needs more punctuation" detection, not just the new
  folder-alignment path. Both now count density from the segment's
  punctuated text instead.
- **A whole-work Kanripo import (100+ juan) could sit at "Finalising" for a
  very long time.** `ensureImportHeaderEntitiesForPaths` synced each file's
  linked work/author entities to the central store individually, inside the
  per-file loop — up to one round trip per file, even though every juan of
  the same work shares the same work and author entities. It now collects
  the entities linked across all files and makes one batched sync call after
  the loop instead.

## v0.1.1-beta.2

### Data

- Added a Turso (libSQL) network backend as an alternative to the local `entities.sqlite` file, so a project's entity database can be shared with genuine, simultaneous concurrent edits from multiple collaborators instead of one file everyone takes turns editing. Opt-in per project; local single-user projects are unaffected.
- Added a one-time migration to copy an existing local project's entities into a fresh Turso database, so switching an in-progress project over doesn't lose what's already tagged.
- Renamed the project file from `jean-baptiste.project.json` to `grognard.project.json` (a rebrand leftover — the app was called "Le Jean-Baptiste" before Grognard). Existing projects keep working under their old filename indefinitely; only newly created projects get the new name.

### UI

- Settings → Project now has a "Shared project database" section: switch a project between local and Turso, paste a database URL and your own scoped auth token, test the connection, and migrate existing local data over.

### Bug fixes

- Fixed the database viewer's authority-duplicates panel throwing "Invalid entity SQLite database path" for Turso-backed projects (found via live two-machine testing).
- Fixed the Turso settings section silently not appearing at all when creating a brand-new project — that dialog runs in a separate window with no access to the bridge the section was reading from.
- Fixed a few raw, untranslated i18n keys showing in that same new-project dialog's authority-matching section.
- Fixed the R2 entity-database cloud backup silently redirecting to whichever project's Turso PEDB happened to be open, instead of always backing up the central entity database (CEDB). It could overwrite the CEDB's backup history with a near-empty per-project logical export the moment a Turso-backed project was opened, and separately suppressed the CEDB's own startup integrity check while such a project was active.

## v0.1.1-beta.3

Grognard is a desktop fork of [LEAF-Writer](https://leaf-writer.leaf-vre.org/), part of [The Linked Editing Academic Framework](https://www.leaf-vre.org/) (LEAF) tool suite; LEAF-Writer is itself an enhancement of CWRC-Writer, developed by the [Canadian Writing Research Collaboratory (CWRC)](https://cwrc.ca). Grognard wraps that web app in Electron for offline, single-user desktop use and adds workflow changes aimed at local editing and East Asian documents — the entity-sync/backup, authority-pack, translation-pane, rewards, and import (Kanripo/Daozang/CBETA/BDRC/Wikisource) work logged above is all downstream of that shared core. Upstream-inherited functionality (tag editing, schema validation, XML tree navigation, table of contents, entity tools, and the VIAF/Wikidata/Getty/DBpedia/GeoNames authority connections) is not re-logged here except where Grognard changes it. See [readme.md](readme.md) for the full upstream lineage and licensing (`AGPL-3.0-only`, inherited from LEAF-Writer).

### Cross-device sync hardening

Continued hardening of the Cloudflare D1 entity-sync Worker/client (Phase 5 of [entity-sync-planning.md](docs/entity-sync-planning.md), [issue #29](https://github.com/grognard-xml/grognard/issues/29)):

- Fixed an entity edited again while its previous version was still mid-push getting silently marked "synced" without the interim edit ever having been sent — the sync engine recorded the entity's live revision instead of the one it actually pushed, so the newer content was lost from sync until the entity happened to be edited again. Now the pushed revision is recorded, keeping the entity dirty for the next run when this happens.
- Added a version tag to the entity content hash (`CONTENT_HASH_VERSION`) with automatic re-baselining: a future change to the hashing/normalization algorithm no longer risks spurious conflicts or false "nothing changed" reads against hashes cached before the change — cached hashes are cleared (not the underlying revisions) and recomputed cleanly on the next sync.

### Cloud backup hardening

Phase 0 of the same plan:

- Added an on-launch prompt for a corrupted entity database: if `checkEntityDbIntegrity` fails at startup, a dialog now offers to restore on the spot (closing cached handles, restoring, and relaunching) instead of only showing a red alert if the user happens to open Settings first.
- That prompt offers whichever backup this device actually has, not just R2: a local Time Machine snapshot of the central database now works too — most users never configure cloud backup and rely on Time Machine instead. Restoring from it preserves merge/delete orders recorded since the snapshot, same as the interactive Time Machine dialog's central tab.
- Fixed the Flatpak build's sandbox permissions silently blocking `safeStorage` (the encryption backing cloud-backup credentials, sync bearer tokens, and Turso auth tokens): electron-builder's own default Flatpak sandbox permissions never include Secret Service (D-Bus keyring) access, so a Flatpak install of Grognard could report no keychain available even with a perfectly good one on the desktop. Added `--talk-name=org.freedesktop.secrets` (alongside the rest of those defaults, explicitly, since setting `finishArgs` at all replaces the defaults rather than extending them).

### Large-batch cold sync

Audit of Phase 5's cold-sync path, same plan:

- Fixed a `seq` collision the out-of-band D1 seed script (`generate-entity-sync-seed.mjs`) could hand out during its own documented usage: seeding a large authority file is meant to be spread across several `wrangler d1 import` runs against D1's free-tier write cap, one file per day if needed, and a real device can push a genuine edit at any point in that multi-day window. The script only wrote the `sync_counter` row (the pull-cursor high-water mark new pushes are reserved against) in its _last_ file — so a push landing after only the first file or two had been imported would be reserved a low `seq` the script had already hardcoded into a not-yet-imported later file. `seq` carries no uniqueness constraint server-side, so the collision wouldn't error; it would silently strand whichever of the two rows a client's cursor doesn't land on, violating the sync protocol's own "seq monotonic and unique per owner" invariant. The counter now reserves the whole range in the first file, before any row lands.

### Worker deploy

- Deployed the two entity-sync contract fixes that had been sitting unshipped since Phase 1 (`localId` adopted as `centralId` on a first push; `contentHash` may be empty on delete) — `grognard-entity-sync`, version `f2ab8784-bf1c-43d8-8e82-d17d5aa8def8`, source pinned to commit `3325d8df2`. Pure code deploy: every D1 migration was already applied remotely, so nothing in the database changed. A D1 Time Travel bookmark was taken immediately beforehand as a precaution.

### Disambiguation panel

- Fixed the disambiguation panel offering unrelated place candidates (e.g. European cities) for a correctly-recognized Tibetan-script mention. Root cause: `fetchLiveCandidates` queries VIAF (via the upstream LINCS reconciliation service) alongside Wikidata for every mention, and VIAF's search has no real Tibetan coverage — for a Tibetan-script query it fails open, returning an arbitrary slice of its geographic authority file instead of no results, and those rows carry no exact-surface filter the way Wikidata's do (VIAF headings are legitimately romanized for CJK, so the same filter can't apply there without dropping real hits). Verified live: querying VIAF-Geographic with the Tibetan word for Lhasa returned Australia, Slovenia, Slovakia, Belarus, Somalia, Sierra Leone, Lesotho, Lisbon, Oslo, and the Solomon Islands — none related to Tibet — while the same query to Wikidata returned Lhasa correctly. `fetchLiveCandidates` now skips VIAF/Getty/GND/DBpedia entirely for Tibetan-script surface text and queries Wikidata only, which already handles Tibetan script correctly and applies its own exact-match filter.

### Entity name integrity

Investigated [issue #53](https://github.com/grognard-xml/grognard/issues/53) (a manually-created toponym that stayed invisible to name search despite carrying a valid authority id) by diffing a reporter's central `entities.sqlite` against a clean one. Found two independent bugs, both reproducing with the same symptom — a resolved/tagged place or person that quietly drops out of every name-based view:

- Fixed `EntitySqliteRepository`'s "classify-from-mention" name insert (used when the Attributes panel types an existing mention as an entity's primary name) hardcoding `is_primary = 0` in its `INSERT` regardless of the computed `name_role`. An entity with no prior name row got its only name stored with `name_role = 'primary'` but `is_primary = 0` — invisible to every label query in the app, all of which resolve the displayed name via `ORDER BY is_primary DESC, id LIMIT 1`. An entity that already had a name (e.g. an authority-pack import) kept showing that old name forever, since the newly "primary" one could never outrank it. The insert now demotes the entity's other names and sets `is_primary = 1` when `name_role` is `'primary'`, matching every other write path in the file.
- Fixed `planLookupResolution`'s mint path using `candidateMeta?.primaryName ?? input.label`, which only falls back to the search label when `primaryName` is `null`/`undefined` — an authority record with `primaryName: ""` (a blank but present field) passed straight through. `mintEntitySqlite` → `createPopulatedEntity` then silently drops the empty name (`if (!text) continue`) while still writing the authority link unconditionally, minting a structurally valid but completely nameless entity — undiscoverable by name search, matching by authority id only. Confirmed the currently-bundled BDRC pack itself has no blank `primaryName` records, so this is a latent gap rather than the confirmed trigger for the reported case; fixed defensively regardless, since any future or third-party authority source could hit it.

Added regression tests for both (`repository.test.ts`, `lookupResolve.test.ts`).

### Placename geo-disambiguation Phase 4–5 ([issue #30](https://github.com/grognard-xml/grognard/issues/30))

Phases 4–5 of [`docs/placename-geo-disambiguation-planning.md`](docs/placename-geo-disambiguation-planning.md): mint/link from merged authority periods, and persist place entities with a `coordinates`/`id` storage mode (not a separate `type="cluster"` schema).

**Phase 4 — merged period description on link/mint:**

- Linking or minting a place (or any entity) from a multi-authority cluster now derives a `"SOURCE: period; SOURCE: period"` display line from each authority's own year/floruit fragment (`mergedPeriodDisplay`) and uses it as a non-destructive description fallback — only when the entity has no description yet, matching the existing enrichment pattern for idnos. Never written back as `startYear`/`endYear`.

**Phase 5 — persisted place entities (coordinates/id):**

- Place entities can carry a persisted latitude/longitude, following the exact same multi-source, accept/reject pattern already used for a person's birth/death dates: a `place_locations` sqlite table records one row per authority source with `origin`/`source`/`status` provenance, one accepted row wins per entity, and the winning coordinate is mirrored onto `places.latitude`/`places.longitude`. Coordinates round-trip through `entities.xml` as `<geo>` elements. Accepting a geo-bearing CBDB/CHGIS/Wikidata place candidate in the disambiguation panel (or Lookup) now persists a coordinate assertion the same way accepting a birth/death year already does; per-entity refresh can backfill coordinates from already-linked authorities.
- New companion tables: `place_storage_mode` (`coordinates` vs `id` per entity), `place_admin_levels` (accept-one-as-active admin-level candidates), and `place_authority_dates` (per-authority date ranges, deleted with the authority on unlink). XML round-trips `type="coordinates"|"id"`, `<note type="adminLevel">`, and `<sourceEntry>` wrappers (mutually exclusive with bare `<idno>` for the same association).
- Origin-place import (`importOriginPlace` / `resolveOriginToPlaceEntity`): a person's confirmed place-of-origin can mint a project place entity whose storage mode follows the three rules in the planning doc (coherent geo cluster → coordinates; geo/admin conflict or no coordinates → id), then backlinks the origin assertions to `#<place-id>`. The entity editor shows a map-pin action on unresolved origin values, plus admin-level accept/reject, a storage-mode chip, and a read-only authority-sources list.

**Kind-aware database UI (same pass):**

- "Noble titles" and "Roles" no longer show for place entities in Database mode's compare/detail card (`EntityCompareCard`) — they were already correctly person-only in the Editor-mode sidebar, but the standalone Database window's card had no kind check at all.
- Removed the "Relations" panel (`EntityRelationsEditor`) from the Editor mode's Database Viewer entirely.
- Both the Editor-mode sidebar and the Database mode card show the accepted coordinate with its source badge; the sidebar lists pending/rejected coordinates with accept/reject/restore. A map icon reuses the disambiguation panel's `PlaceComparisonMap` for a single-pin view.

### Kanripo import normalisation

- Fixed the Kanripo import wizard's "Hard replacements" character-normalisation option (`plugin-kanripo-import`), which applied a simp/trad collapsing table (乎/於→于, 炁→氣, plus a broader simplified→traditional table) directly to the transcription text being written into the document. That table was only ever meant to say two characters read as _the same thing_ for the purposes of finding textual parallels (n-gram/paragraph matching against a reference source) — not to actually rewrite one character into another in the transcription itself, which silently altered the source text. Removed the option from the import wizard and the underlying `hard_replacements` normalise mode entirely; that table is now applied only to the comparison key used when matching a Kanripo paragraph against a parallel reference source (`normalize_para_key`), never to output text.

### Editor dark/light theme sync

- Fixed the TinyMCE editor pane not following the system theme back from dark to light (it would switch to dark instantly but get stuck on dark after switching back to light). The upstream editor only re-syncs its content skin CSS when it hears a `changeTheme` DOM event, and that event was only ever dispatched from the explicit Settings → Appearance toggle — the live OS `prefers-color-scheme` tracking path (`Providers.tsx`, active whenever Appearance is set to "System", the default) updated the app's dark-mode state directly without dispatching the event, so TinyMCE's iframe stylesheet was left stale on OS-driven theme changes. `Providers.tsx` now dispatches `changeTheme` alongside the state update on that path too.

### Pasted glyph images (vectorized inline characters)

Paste or drop a character image into an on-disk TEI file to insert a palaeographic glyph that behaves like surrounding text — distinct from Kanripo gaiji (which keeps the raster PNG as `background-image`):

- Vectorizes via the Electron main process (composite on white → threshold → despeckle → crop to ink → potrace) into a `currentColor`-filled SVG, saved beside the document under `_glyphs/` together with the raw source PNG. Markup is `<g type="glyph">` wrapping a hidden `<graphic type="source">` (provenance) and a visible `<graphic type="normalized">` (the SVG). Right-click can replace the image and re-trace.
- Renders with a CSS mask painted as `background-color: currentColor` (data-URI inlined so the app's `grognard://` asset scheme is not blocked as cross-origin). Earlier attempts that injected live `<svg>` into the TinyMCE DOM looked correct until save: the tagger's XML model does not keep unmarked foreign markup, so the glyph vanished on reload.
- Fixed the glyph rendering gray instead of following the font colour. Stock schema CSS (`tei.css`'s `graphic { color: gray; content: "{" attr(url) "}" }`) is rewritten by `schemaManager.loadSchemaCSS` onto `*[_tag="graphic"]` and injected into the Visual editor — so the gray was applying on the real editing surface, not only a raw-XML reading view. Glyph chrome now forces `color: inherit` (and kills the rewritten `content`) so the mask tracks surrounding text.
- Fixed the wrap sitting at roughly twice a CJK character's width: layout is a fixed 1em×1em cell with `mask-size: contain` (ink aspect no longer stretches the slot), and show-tags pills are suppressed for `g[type=glyph]` the same way Kanripo already suppresses them for `g[type=kanripo]`.
- Fixed freshly inserted glyphs hanging a full line below the baseline while looking correct after save-and-restart. The tagger seeds every new empty structure tag with `\uFEFF` so TinyMCE will not delete it; TEI `<graphic>` cannot contain text, so an XML reload builds those elements empty and they align. The sentinel text strut inside a `display:block` 1em box was what threw insert-time alignment off. Glyph styling now strips that sentinel and marks `_textallowed="false"`. Source → Visual without edits also re-runs graphic refresh (that path previously skipped the TinyMCE reload entirely when the buffer was unchanged, so a broken insert stayed broken).
- `vertical-align: baseline` aligns a glyph's masked em-cell to the font's alphabetic baseline, but CJK ink is conventionally drawn against a lower ideographic baseline, so the cell reads as sitting slightly high next to real CJK text by an amount that depends on the surrounding font - there is no API to query that gap, so it cannot be computed automatically. The downward nudge is now the `--lw-glyph-baseline-shift` custom property (declared on `body` in `editor.css`, default `0.22em`, tuned by eye against the actual editor font) instead of a value baked into the transform, so it can be corrected per project/font without a rebuild.
- Fixed every glyph insert being schema-invalid on every schema that defines `<g>` at all (TEI All, TEI Simple Print, jTEI, CBETA - confirmed by reading each RNG directly): `<g>`'s content model is text-only, so the `<graphic>` children `insertGlyph` wrote were never legal there, regardless of the mask/rendering work above. Glyphs now use the standard TEI mechanism instead: a bare `<g ref="#id">` in the running text, with the actual `<graphic>`s registered once in `<teiHeader><encodingDesc><charDecl><glyph xml:id="id">` (whose content model explicitly permits them) - valid without patching any schema. That header lives separately from the visual editor's DOM (stripped before load, merged back at save - see `stripTeiHeaderForVisualEditor`/`mergeEditorBodyWithStoredHeader`), so reading and writing it goes through `window.__desktopStoredDocumentXml`, the same global already used for this elsewhere in the app (`useTeiHeaderRepairPrompt.tsx`, `autoTagging/documentContent.ts`). TEI Lite is the one exception: it defines neither `<g>` nor `<charDecl>`/`<glyph>` at all, so glyphs there fall back to a bare `<graphic type="glyph">` directly in the running text (the only mechanism it actually offers), without the source-provenance sibling or a right-click replace option. Documents with the previous `<g type="glyph"><graphic>...` shape keep rendering correctly; only new inserts use the new shape.

### CHHIV plugin (Chinese palaeography)

New plugin, `plugin-chhiv` (Character Handling for Historical Inscription Variants). Off by default like every other plugin - enabled per project from Tools → Plugins, and the setting persists until turned off. Adds a "CHHIV" toolbar menu, alongside Norbert's, with two entries:

- A plain symbols palette (from `plugins/paleo-clever-idea.md`'s notation table) - illegible/damaged/lacuna marks, repetition and ink marks, and bracket pairs for supplied/corrected/superfluous text. Deliberately does no semantic TEI tagging (no `<unclear>`/`<supplied>`/`<choice>`): each entry inserts plain text at the cursor, or wraps the current selection for bracket pairs (inserting both halves with the cursor left between them when nothing is selected). Shown as a compact grid (the symbol itself, large; the description as a hover tooltip) rather than the original one-row-per-symbol menu, which buried ~26 mostly-glyph-sized symbols in a tall scrolling list of mostly text. Reusing an existing glyph image is a separate menu entry, not mixed into this grid.
- A glyph-reuse palette: every `<g>`/`<graphic>` glyph already inserted somewhere in the document (via the pasted-glyph feature above, in any of its three markup shapes) is deduped by its resolved image and offered as a clickable thumbnail grid; clicking one inserts that same glyph again at the cursor without re-vectorizing or writing a new asset, and the dialog stays open for repeated reuse.

Also adds a manuscript "format" field (書/簡/牘 - book/slips/boards) to file metadata, gated the same way as the rest of CHHIV's UI (`isPluginEnabled`). TEI All is CHHIV's actual target schema, so on TEI All the field round-trips through proper TEI (`msDesc/physDesc/objectDesc/@form`); every other schema (including CBETA, which CHHIV is not expected to be used with) gets a simpler `<note type="format">` fallback instead of forcing `msDesc` scaffolding onto documents that don't already use it. A document that already stores the field one way keeps being read/written that way regardless of which schema is active, so opening an unrelated schema can't silently flip or destroy an existing value.

- Fixed inserting a second glyph right after a first one piling it inside the first instead of placing it beside it (visually, two masked characters stacked on top of each other), and fixed glyphs being un-deletable with Backspace/Delete once inserted - both traced to the same cause. `addStructureTag`'s default insert path deliberately leaves the selection _inside_ the new tag's `﻿` sentinel content, so typing over it can fill the tag in - correct for an ordinary text tag, but a glyph never gets real text content (`_textallowed="false"`, `contenteditable="false"` once styled), so leaving the caret inside it was actively wrong: a second glyph's insertion bookmark captured that stale "inside the previous glyph" selection and landed nested inside it, and TinyMCE's normal click-to-select/Backspace-to-delete handling for `contenteditable=false` widgets never worked because the caret wasn't sitting beside the element the way it expects. `insertGlyph` and the CHHIV glyph-reuse palette's `insertExistingGlyph` now explicitly move the caret to just after the inserted element once it's in the DOM.
- Fixed the legacy dual-graphic glyph shape (`<g type="glyph"><graphic type="source"/><graphic type="normalized"/></g>`, still rendered for documents inserted before this feature moved to the schema-clean `<g ref="#id">` shape) letting Backspace delete just the `<g>` wrapper while leaving its two `contenteditable="false"` `<graphic>` children behind as orphaned siblings in the running text - "deletes the container, but not the image." Every other glyph shape is a single element that's itself `contenteditable="false"`, so TinyMCE treats it as one atomic click-to-select, Backspace-to-remove widget; this legacy shape split the glyph across a wrapper and children and only ever marked the children non-editable, leaving the wrapper a normal editable element. The wrapper itself is now `contenteditable="false"` too, so the whole glyph deletes as one unit like every other shape. A document with glyphs already split apart this way by the bug (orphaned bare `<graphic>` elements, no `<g>` wrapper) needs those cleaned up by hand; this only stops it from happening going forward.

### Structure toolbar menu

New built-in "Structure" toolbar menu (icon next to Auto-tagging), available on every schema and every UI language - not a plugin, not gated behind any settings toggle. Offers Heading, Page break, Line break, and Split paragraph, and unlike a plain insert-at-cursor, each one places its element wherever the active schema's actual content model allows it, splitting structure around the cursor if needed rather than producing an invalid document:

- `insertStructuralElementAtCursor` (`structuralInsert.ts`) walks outward from the cursor's innermost tagged ancestor and asks the live schema (`schemaManager.isTagValidChildOfParent`, the same RNG-derived check auto-tagging's containment logic uses) which level actually accepts the new element. Inserting a heading inside a `<p>` - not a valid `<head>` parent on any registered schema - splits that `<p>` into two and inserts `<head>` between them as a child of its `<div>`, instead of nesting it somewhere invalid or refusing outright. A page/line break, valid directly inside `<p>` on every schema checked, needs no splitting and just inserts at the cursor.
- Page/line breaks get the same textless-widget treatment this session's glyph fixes settled on (`schemaManager.canTagContainText` decides which): non-editable, caret moved just past the inserted element, so they're click-to-select and Backspace-to-delete like a glyph, and don't inherit the same piling/undeletable bugs that motivated those fixes. A heading keeps the normal "caret left inside, ready to type" behaviour, since it does hold text.
- Splitting an element that's only partially inside the browser's split range (e.g. the cursor sitting in the middle of an entity span) can leave a real, cloned duplicate of that entity with the same tagger id in both halves; `structuralInsert.ts` detects and rekeys these before they land in the DOM, and strips a duplicated `xml:id` off the split-off half the same way, since both are document-uniqueness violations that would otherwise corrupt the document silently.
- Page break, line break, and heading now open a small prompt (built on the existing `'simple'` dialog type, not a new one) asking for a page/line number or the heading's text before inserting - cancelling inserts nothing. A blank page/line number inserts a bare `<pb/>`/`<lb/>` with no `n` attribute; a heading's text is written directly into the new `<head>`, and the cursor moves on to the paragraph after it rather than landing inside the heading itself, so it doesn't feel like editing continues there.
- A heading inserted with nothing after it (typically because it landed at the very end of a document or section, where there was no following `<p>` to split) now gets an empty paragraph appended after it automatically, the same as splitting mid-paragraph would have produced - a section that's just a bare title with no body reads as broken.
- These single-field prompts have no visible buttons at all: Enter confirms, Escape or a backdrop click cancels. `SimpleDialog` (the shared `'simple'` dialog type every one-off dialog in the app is built on) now passes its `Body` an `onSubmit` callback that confirms exactly as if the primary button had been clicked, and skips rendering the button row entirely when a dialog declares no `actions` - a general capability for any current or future minimal one-field popup, not something specific to this feature.

### Palaeographic glyphs in the translation pane and footnotes

Paste/drop a character image now works in the translation pane and its footnotes too, not only the main Visual editor - a plain-DOM, plain-`Range` counterpart to the main editor's `writer.tagger`-based glyph pipeline (`translationGlyphs.ts`), since this pane holds real element names directly (`<note>`, `<bibl>`, `<ref>`...) rather than the main editor's `_tag`-attribute-on-a-generic-span convention that glyph rendering/insertion there is built on:

- Reuses the vectorization pipeline as-is (it was always UI-framework-agnostic Electron IPC) and the clipboard/drag helpers already used by the main editor's own paste/drop handling. Adds drag-and-drop to the translation pane and footnotes for the first time - previously only paste existed there at all.
- Deliberately the bare `<graphic type="glyph">` shape only (no `<g>` wrapper, no source-provenance sibling, no `<teiHeader><charDecl>` registration): translation files aren't schema-validated at all, so there's no conformance reason to use the heavier mechanism the main editor needs for schema-validating documents. Assets live under `_glyphs/` next to the translation file itself, not the main document.
- `sanitizeTranslationFragment` (runs after every paste, main-body and footnote alike) strips any element not on an explicit allowlist, and separately strips `contenteditable`/`style` as "editing-only" from _every_ surviving element on _every_ paste, not just newly-pasted content - both would have silently deleted a pasted glyph, or at minimum wiped its non-editable/masked-CSS styling the next time anything else nearby was pasted. `graphic` is now in that allowlist, and glyph styling is unconditionally reapplied after every sanitize pass, the same "reassert after every paste" pattern this pane already uses for footnote/citation/entity/date fields for the identical reason.
- Fixed dropping an image inserting the browser's own raw, full-size, unvectorized `<img>` instead of a glyph. A drag can carry an image three different ways depending on its source - a real OS file, a self-contained `data:` URI (dragging an already-rendered image from elsewhere in the app or a web page), or a remote URL (dragged off a live page) - and the drop handler only recognized the first and the last of those, and only the last when the URL happened to be `http(s)://`. A `data:`-sourced drag (the likely case for an in-app source) matched none of them, so detection failed, nothing called `preventDefault()`, and the browser's own default image-drop behaviour ran unopposed. Drop detection now also reads a `data:` URI directly out of the dragged HTML (no network/IPC fetch needed - the bytes are already in the string) and, as a last resort, recognizes an `<img>` tag with a src none of the three paths can actually read (e.g. a local `file://` src, unreachable without a dedicated IPC channel this doesn't have) - blocking the browser's fallback and reporting a clear failure instead of ever letting a raw image insert itself.
- Fixed a glyph paste/drop failure surfacing as nothing happening at all: the async insert pipeline had no error handling, so an exception thrown anywhere in it (vectorization, disk write) became a silently swallowed unhandled rejection. It's now wrapped in a try/catch that reports the failure via the same snackbar already used for a recognized-but-unavailable insert.

### Office title translations (Huckbot5000/MaxiRicci7000 procedural fallback)

- The place+suffix procedural template (太守/刺史/令 → "Commandery Governor of X"/"Regional Inspector of X"/"District Magistrate of X", in `proceduralOfficeGloss.ts`) was already wired into the disambiguation candidate picker and the bulk authority backfill, but only fired for offices matched against a CBDB/Norbert authority-pack row. An office minted as "create new" (no pack match — the common case for Norbert-sourced offices, since Huckbot5000/MaxiRicci7000 generation was scoped to CBDB's own headword list, not Norbert's) got no fallback at all. `persistOfficeTranslationNames` (`officeGlossLookup.ts`) now applies the same procedural template itself, keyed on the office's primary name, whenever no authority-sourced English/French gloss is supplied — so any office entity minted anywhere in the app (tagging accept, manual entity lookup-and-link, future callers) gets a gloss automatically when its name fits the pattern, not only ones that happened to match a pack row first. See [issue #57](https://github.com/grognard-xml/grognard/issues/57) for the broader gap (most Norbert offices still have no translation because the offline generation runs never targeted Norbert's headword list at all — this fix only closes the point-of-creation gap, not that one).
- New procedural template for compound offices Norbert's own data already links by `parentOf` edges (e.g. 太子 + 右庶子 → 太子右庶子, "Right Serviceman of the Heir Apparent") — `proceduralParentOfGloss.ts`, ported from the offline `authoritypacks/huckbot5000/proceduralParentOf.mjs` script the same way place+suffix was, and reading the already-installed `norbert/office-relations.ndjson` pack (a new sidecar pack id, `norbert-office-relations`) rather than requiring a new pack release. Deliberately scoped to the same reviewed allowlist as the offline script (太子/公主/親王) — most of Norbert's other 231 distinct "parent" office strings (領/都督/開府/平/…) are rank or verbal modifiers, not institutional nouns, and "{X} of the {parent}" would be nonsense for those; widening the allowlist needs its own per-parent review, not a blind expansion. Wired into every place the place+suffix template already runs live: disambiguation candidate decoration (`applyParentOfGlossToCandidate`, via `authorityTagBomb.ts`), the manual entity-lookup search used by the disambiguation panel and entity editor (`applyParentOfGlossToPackRow`, via `authority-pack-lookup.ts`), and the bulk authority backfill (`sqliteAuthorityBackfill.ts`), so it reaches both newly-tagged and already-imported offices. The template requires the compound's "remainder" office to already have its own gloss (from an installed pack or the place+suffix template) to combine with the parent's — offices with an uncovered remainder still won't get a gloss from this pass alone.

### Authority badge links

- Fixed the DILA authority badge on a place entity opening the DILA **person** lookup page instead of the place one. `authorityLookupUrl` (`entityDb/authorityLinks.ts`) built every DILA link with `DILA_PERSON_URL` unconditionally, regardless of the entity's kind. It now uses `DILA_URL` (`disambiguationCandidates.ts`), which already dispatches correctly on the `PL`-prefixed DILA place-id convention and was already used elsewhere in the same file — this call site was simply left on the older, person-only helper.

### Placename geo-disambiguation — DILA modern-district centroid fallback

- DILA place records almost never carry their own `<geo>` point (~0.6% do), but many carry a `<district>` field naming the modern administrative equivalent (e.g. `中國-河南省-商丘市-民權縣`). The authority-extraction pipeline (see the authority-extraction changelog) now resolves that chain against a vendored province/city/county centroid gazetteer and attaches the match as `metadata.geo` when DILA's own `<geo>` is absent, lifting DILA place-geo coverage from ~0.6% to ~2%. The resulting point is a present-day administrative centroid, not the historical site, so it is markedly coarser than a direct CBDB/CHGIS/DILA `<geo>` point (see the caveat in [`placename-geo-disambiguation-planning.md`](docs/placename-geo-disambiguation-planning.md)) — this is documented once there and in the authority-extraction package's README rather than tagged per record.

## v0.1.1-beta.4

- Updated Structure, CHHIV, and Advanced Tag Transform icons

### CHHIV palaeography palette

- Fixed the reduplication/重文 entry inserting `〓` (U+3013 GETA MARK, Unicode's generic "unknown/missing character" placeholder), reused only because it looks similar — the palette now inserts 𖿣 (U+16FE3 Old Chinese Iteration Mark), the dedicated Unicode character for this exact manuscript mark.
- Added a hook mark/鉤識號 entry (𖿢, U+16FE2 Old Chinese Hook Mark), previously missing from the palette entirely.
- Both are in Unicode's "Ideographic Symbols and Punctuation" block, added in version 12.0 (2019) specifically for Warring States/Qin/Han manuscript marks; font coverage is still thin outside BabelStone Han.
- Filed [issue #58](https://github.com/grognard-xml/grognard/issues/58) to track a future "mark selection as…" semantic layer (存疑/補字/脫文/衍文/訛字/合文/重文 → real TEI markup with per-project notation config) on top of today's plain-symbol insertion.

### CHHIV glyph composer (Phase 1)

- Added a project-level glyph registry (`project-glyphs.json` at the project root, cached SVGs under `_glyphs/`) so a locally-composed unencoded character is a first-class, reusable object shared across every document in a project, rather than duplicated per-file — same local/shared tension already solved for `entities.sqlite`.
- Added a basic component-based composer ("Compose character…" in the CHHIV menu): pick an IDS layout (⿰⿱⿴⿸⿹⿺⿻), name two components (an ordinary Unicode character typed/pasted, or an existing project glyph), preview, save. Renders via `@kurgm/kage-engine` (GPL-3.0), the same engine GlyphWiki's own editor uses, so composed glyphs stay in the same KAGE representation GlyphWiki itself would produce. No manual drag/scale geometry or stroke-level editing yet — deliberately deferred.
- Bundled a small (`kageCore.json`, ~17 MB uncompressed) dependency-closed subset of GlyphWiki's public dump — the ~139,860 canonical single-codepoint entries plus every component they reference — so the composer can use ordinary Unicode characters as components fully offline, without shipping GlyphWiki's full ~295 MB dump. Built and validated by `scripts/extract-glyphwiki-kage-core.mjs`: all seed glyphs render via `@kurgm/kage-engine` with 26 unresolved sub-component references (real gaps in the dump itself). A GlyphWiki search/adoption index (the far larger Phase 2 undertaking) is explicitly deferred.
- Extended `<charDecl><glyph>`'s registration to carry `<mapping type="ids">`/`<mapping type="kage">` entries alongside the existing `<graphic>` children, so a composed glyph's structure and provenance travel with its per-document cache entry, not just its rendered image.
- A save is refused outright — not silently accepted with missing geometry — if either component doesn't actually resolve; `kage-engine` renders the rest of a glyph anyway when a sub-component is missing, so a clean-looking render is not by itself proof every component was found.
- Fixed "Compose character…" throwing `Cannot access 'openComposeCharacter' before initialization` on click. The dialog's dependency graph pulls in the bundled ~17 MB `kageCore.json`; a static top-level import of it split into its own chunk, and the toolbar became clickable before that chunk finished loading. The composer dialog is now dynamically imported at click time instead — the same lazy-loading pattern every other host module in this plugin system already uses, applied one level down since the CHHIV module's other two (cheap) dialogs still load eagerly.
- Fixed the composed-glyph preview rendering at its raw 200×200 size and overlapping the Save button instead of fitting its preview box: `kage-engine`'s SVG output carries its own hardcoded `width`/`height` attributes, which win over a plain CSS size on the wrapper unless the `<svg>` itself is targeted.

### CHHIV glyph composer (Phase 2 — "find before compose")

- Added a "does GlyphWiki already have this?" candidate search: while composing, the two named components are checked against a bundled compound-glyph index, and any GlyphWiki entries that already combine them as their two direct parts show up as clickable thumbnails — independent of which IDS layout is currently selected, since GlyphWiki's real geometry for a pair may not match the composer's own default box shape. Clicking one adopts it as a project glyph instead of composing a fresh one, keeping the original GlyphWiki entry name as provenance (`sourceType: 'glyphwiki'`).
- Deliberately scoped to direct-containment only — "does some entry use exactly these two components" — not the general nested-component search a full GlyphWiki index/`gwsearch`-style engine would do; that's still deferred. Built via `scripts/build-glyphwiki-compound-index.mjs`, restricted to compounds whose both components are already in `kageCore.json`, so every candidate is guaranteed renderable offline with data already shipped. Real numbers from the 2026-09-23 dump: 282,518 qualifying entries out of 467,216 total two-component compounds in the full dump, bundled as a 29.07 MB (5.31 MB gzipped) compact index.
- Spot-checked against a real, non-synthetic GlyphWiki entry (not one this composer generated itself) to confirm the pipeline renders genuine "found via search" geometry correctly, not only its own compositions.

### Inline gaiji images from Word (paste and .docx import)

- Pasting a Word selection whose text has picture-characters (gaiji set as inline images) mixed in no longer loses them. Before, the images either vanished from the paste or looked like they had pasted, as untagged `<img>`s, and were then silently dropped from the XML on save. Grognard now asks whether to convert them: **Enter** converts every image into a glyph at its exact position, **Backspace** pastes the text only, **Escape** cancels the paste. The pasted text itself goes through the same Paste Special logic as a plain-text paste.
- Importing a `.docx` asks the same question once for the whole import (same keys; Escape cancels before anything is written). Converted glyphs are identical to pasted ones: assets in `_glyphs/` next to the document, `<g ref="#…">` plus one `<charDecl><glyph>` entry per distinct image (inline `<graphic>` on TEI Lite; Orlando imports keep the text only). Documents without images import exactly as before: the image-aware extraction reproduces mammoth's raw text byte for byte, and a test checks this.
- Glyph ids are now a hash of the image bytes, so the same gaiji used forty times becomes one glyph referenced forty times, like a character in a font. This also fixes an id collision risk when several glyphs are created in the same millisecond. Pasting an image the document already has reuses the existing declaration and leaves any `<mapping>`s on it intact.
- Images that can't be converted (EMF/WMF, or a Word temp file that is already gone) become 〓 (geta mark) at their position, with a notice, rather than disappearing.
- Pasted gaiji are now traced from Word's RTF clipboard version when it has more pixels. Word's HTML version only has a screen-sized copy of each image: a gaiji at text size can be 13×25 px, and some are cropped, which traced into illegible blobs. The RTF version carries an EMF wrapping a bitmap at about 3× that size (42×48 for the same character), which traces legibly. The bitmap is extracted in the main process (`rtfImages.ts`: EMF/WMF bitmap records and raw DIBs; PNG/JPEG pictures are used as-is; Word's `\nonshppict` duplicates are skipped, including when Word for Mac labels EMF data as `\wmetafile8`). Each image uses whichever copy is larger, so an original that Word passes through the HTML untouched still wins. RTF copies are only used when the RTF and HTML contain the same number of images. Word's original never reaches the clipboard, so `.docx` import remains the full-resolution route.
- Saving now removes `<charDecl><glyph>` entries that nothing in the document references any more, such as a badly pasted gaiji that was deleted and recomposed. It then removes `<charDecl>`/`<encodingDesc>` if they are left empty, since TEI doesn't allow them empty. Only declarations in the shape Grognard writes are touched (only `<mapping>`/`<graphic>` children, both graphics under `_glyphs/`); hand-authored ones are never removed. A document with nothing to prune is saved unchanged. Pruned entries are kept for the session, so undoing a glyph deletion after a save restores its declaration at the next save. Files in `_glyphs/` are never deleted, because that folder is shared by every document beside it.
- Word's clipboard HTML points at temp files instead of embedding the images. These are read through a new narrowly scoped IPC call (`readPastedImageFile`) that only accepts image files inside a `msohtmlclip` folder or the system temp directory.
- Known issue: the paste prompt ("Convert images to glyphs?") still uses the older jQuery UI dialog, like Paste Special, rather than the standard MUI dialog the rest of the app uses. The `.docx` import prompt already uses the standard dialog. The paste prompt's behaviour and keys are final; only its appearance still needs to move to the standard dialog.

### Kanripo parallel punctuation (title marks and spaces)

- Title marks 《》 (and the middle-dot ·) are now copied from a parallel source. They were missing from the set of marks the transfer recognises, so a stretch like `《周易》本義` came through as `周易》本義` — and a title at the start of a paragraph lost its opening 《 entirely, because leading marks had nowhere to attach.
- Ordinary spaces and the wide Kanripo citation space (　) are now removed when punctuation is written back into the body. They were only being skipped when looking ahead for notes, then put back into the XML, which left gaps next to 「」.
- The editor's "strip East Asian whitespace" cleanup now also removes that wide space, and is on by default (still safe around Latin words).

### CHHIV glyph composer (Phase A — recognize already-encoded characters)

- Added the check zi.tools performs first, before anything else, which the composer was missing: does the exact composition being built already have a standard Unicode decomposition on record, independent of GlyphWiki entirely? While composing, if it does, the composer now foregrounds the real character — codepoint and an "Insert as plain text" button — above the SVG preview and any GlyphWiki candidates, since this is a stronger result than "some non-standard glyph happens to combine the same parts": the structure itself is already ordinary, encoded text.
- Built from the CHISE IDS project's `ids.txt` (`scripts/build-ids-unicode-index.mjs`, 91,708 exact-match entries, 1.92 MB uncompressed / 0.59 MB gzipped — by far the smallest of the three bundled composer datasets). Validated directly against zi.tools' own live behavior (not just internal consistency): the same two test compositions checked live on zi.tools resolve identically against this bundled data offline.
- Calibrated rather than assumed: checked all 13,645 existing GlyphWiki compound-index entries with ordinary components, and 5.2% (704) already have an assigned Unicode codepoint under some ⿰/⿱ ordering — real, non-trivial, more modest than an earlier anecdotal spot-check suggested.
- License: GPL-2.0-or-later (CHISE project), logged in `THIRD_PARTY_NOTICES.md` under the same AGPL-combination reasoning as `@kurgm/kage-engine`.

### CHHIV glyph composer (Phase D — recursive nesting in one view)

- A component slot can now itself be "not yet resolved — compose it": clicking "Compose this part" turns that field into its own inline operator picker and pair of sub-fields, to arbitrary depth, instead of requiring a save-then-reopen round trip through a saved project glyph id. Triggered by the first real manuscript character tried against the composer — a right-hand side that was itself an unresolved two-part compound — so this was reprioritized ahead of the other planned composer-redesign phases rather than done last as originally scoped.
- Every nested sub-part is persisted bottom-up as its own real, independently reusable project glyph when the composition is saved — not just the outer result — so composing a nested character inline leaves the same trail as composing and saving each part one at a time by hand.
- Found and fixed a real bug while testing this: the renderer's "any missing geometry?" check only ever looked at a composition's own top-level references, never at what its referenced sub-components themselves pointed to. That was safe while every referenced component was a previously-saved, already-validated glyph; the new live nested preview breaks that assumption, since a sub-part being composed inline isn't validated yet. A broken component three levels deep produced a clean-looking preview with no warning. Caught by a test, not inspection.
- Added a render-smoke test for the composer dialog. Phase C later replaced the "Compose this part" button with the layout square, and the test now follows that: focus a box, pick a layout, and confirm the nested boxes mount. This class of self-referential UI is exactly where a stale hook dependency or ordering bug likes to hide, and `tsc` doesn't catch it.

### CHHIV glyph composer (Phase C — layout square)

- The composer no longer asks for a layout by name in a dropdown. A palette of small diagrams sits above a square, and the typing boxes sit in that shape: left and right, above and below, three columns, or a character surrounding another. Click a box, then a diagram, and that box becomes its own smaller layout. Click the square itself to change the outer layout again. An × removes an inner layout; if more than one of its boxes has something in it, it stays until the extras are cleared.
- The description string (⿰木? and so on) is shown beside the square as you type. The Unicode match, the drawing, and Save and insert stay in that same column. The dialog is wider so the square and the result can sit side by side.

### CHHIV glyph composer (Phase B — all 12 IDS operators)

- The composer's operator list now covers all 12 standard Ideographic Description Characters, not just the 7 binary ones from Phase 1 — adding the two three-part layouts (⿲ left/middle/right, ⿳ top/middle/bottom) and the remaining enclosure variants (⿵⿶⿷).
- ⿲/⿳ need a third component field, so the composer's two-component model is now variable-length throughout — composing, previewing, saving, and a project glyph's own recorded component list all take an ordered list of components instead of a fixed pair. Selecting a three-part operator (at the root, or on any nested sub-part) adds a third field on the spot without losing what was already typed into the first two; switching back removes it the same way.
- All existing compositions and tests for the ordinary two-part case are unaffected — confirmed by updating every existing test to the new calling convention and checking they still pass with the same assertions.
- Real-data check beyond the unit tests: composed three real characters (木木木, a "森"-shaped left/middle/right) and confirmed it renders correctly against the actual bundled component data.

### CI fixes after the glyph composer phases

- Fixed a typecheck failure: the composer dialog used the `ComposerSlot` type without importing it.
- macOS builds (CI and release) now give Node a 6 GB heap. The bundled GlyphWiki data (~47 MB of JSON) pushed the webpack build past Node's default ~2 GB limit on the 7 GB macOS runners; locally the build peaks at about 4.3 GB. Loading that data at runtime instead of bundling it would be the longer-term fix.
- The vendored cjkvi-ids README is now excluded from Prettier, like the other vendored glyph data.

### Kanripo import: TinyMCE crash during bulk fill-gaps

- Fixed the Kanripo import dialog's per-juan "Fill gaps" button crashing TinyMCE (`Cannot read properties of null (reading 'innerWidth')`, thrown from deep inside TinyMCE's own bundled UI code) when run repeatedly across many juan: each click unconditionally switched the live editor to the juan it had just processed, even though the import dialog stays open on top and the row's own coverage bar already refreshes independently. Switching documents 100+ times in a tight loop was unusually heavy editor churn compared to normal single-file use, and the crash always landed on that switch. The row no longer force-opens its file — coverage still updates, the editor just stays put.
- Added a power-save blocker (`prevent-app-suspension`, ref-counted across every long AI run — fill-gaps, auto-tagging, translation, disambiguation review, not just Kanripo import) for the duration of any AI run. A separate, harder-to-pin-down crash turned up in the same area after a system sleep during an unattended long-running fill-gaps pass: Chromium suspends the renderer's timers and network activity during sleep, and TinyMCE's undo-manager internals aren't robust to resuming cleanly afterward — a known, still-open class of upstream bug, not something fixable from Grognard's side. Keeping the system from sleeping for the run's duration (the display can still turn off) sidesteps the trigger.
- The import dialog gave no clear "finished" signal beyond a per-juan coverage bar sitting at its final value, easy to mistake for a hang on a long batch. Once a batch import finishes with no failures, the dialog's primary button now reads **Close** instead of **Import**.

## v0.1.1-beta.5

### Plugin Python calls could fail right after opening a project

- Fixed `Plugin kanripo-import has no manifest.entry.python.module` when running **AI punctuate** (or any other plugin Python call) shortly after opening a project. Opening a project clears the cached plugin list, and nothing guaranteed it was rebuilt before the first Python call, so the plugin looked uninstalled. `runPluginPythonCli` now reloads the plugin list when the cache is empty.

### Structure → Heading

- **Heading no longer lands in an invalid place.** Inserting a heading mid-section produced `Tag head not allowed in div` because TEI only allows `<head>` as the opening element of a `<div>`. When the cursor is mid-section the `<div>` is now split so the heading starts a new section.
- **A `type="juan"` div is never duplicated.** Splitting a juan div used to clone `type="juan"` onto every half, leaving several sibling juan divs and breaking everything that addresses "the juan div". The new section is now nested inside the juan as an untyped `<div>`.
- **Selected text becomes the heading.** Select text inside one paragraph and choose Structure → Heading: the selection (trimmed, whitespace collapsed) becomes the heading, with no prompt. Whole-line and triple-click selections that end at the start of the next paragraph are handled, and no empty `<p>` is left on either side. Selections spanning several paragraphs still fall back to the prompt.

### Kanripo parallel punctuation: multiple divs, Wikisource fetch

- **The dialog now sees every juan div.** Segment-and-punctuate, Fill gaps and AI punctuate located "the juan" with a non-greedy regex that stopped at the first `</div>`, so a file with several headings (several divs, or nested divs) was truncated to its first div and the transfer reported 0% overlap. The lookup (`matchJuanDiv`) now spans all consecutive top-level `type="juan"` divs, matches nested divs by depth, and writes the result back over the whole region.
- **Wikisource licence boilerplate is stripped** from fetched text ("此…作品在全世界都属于公有领域…", "Public domain"). The nested licence banner defeated the old regex, so ~40 stray characters diluted the reference text and could push it under the 80% match threshold.
- **Poem pages that link to an edition are no longer mistaken for a work index.** `zh.wikisource.org/zh-hant/江賦` transcludes 昭明文選 卷12 and so was rejected as "a work index (60 卷)". A page whose own text is running prose or verse (enough Han with sentence-ending marks, whether set as paragraphs or one short verse line per line, so `巫咸山賦`, which links to 藝文類聚 卷007, fetches too) is now fetched as a single work; real indexes (昭明文選, 藝文類聚, 後漢書, 史記) still raise the index error.
- **A trailing editorial source note is no longer treated as text.** Reconstructed Wikisource texts end with a line like "（《藝文類聚》九，又《書鈔》一百四十六引六條）" (`鹽池賦`); its characters counted against the match and pushed a correct poem under the 80% coverage threshold. A whole-line parenthetical containing a `《…》` citation at the end of the page is now dropped (in-text citations are kept).

### Kanripo import: gaiji use the glyph pipeline

- Unresolved `&KRnnnn;` gaiji were imported as bare PNGs in `_gaiji/` (`<g type="kanripo"><graphic/></g>`), so unlike pasted or .docx images they were not vectorised, sized or aligned. After conversion, each is now run through the same pipeline as image import: traced to SVG, written under `_glyphs/`, and referenced as `<g ref="#glyph-…">` with a `<charDecl>` entry (inline `<graphic>` on TEI Lite, nothing on Orlando). Identical gaiji share one glyph. A gaiji that can't be converted keeps its PNG form. Files imported earlier are unchanged.
- Added a `readBinaryFile` IPC (read-path guarded) so the renderer can read the copied PNGs.

### Find and replace: stale hit positions in Visual mode

- Match positions drifted after any edit in Visual mode, so results pointed to the wrong places, even after re-searching or reopening the panel. Search measured offsets against the tab's saved copy of the XML, which only refreshes on save or tab switch, not as you type. Search and Replace / Replace All now read the live editor content (with the stored `teiHeader` re-attached, as on save) and sync it into the tab first. Replace could previously apply a hit at stale offsets and overwrite recent edits.
- Clicking a result, or stepping with next/previous, re-syncs too: if the document changed since the results were computed, the search is re-run and lands on the same match (by index within its file).

### Structure → Subsection

- New **Subsection** item in the Structure menu. It moves everything from the cursor to the end of the current `<div>` into a new child `<div type="subsection">` opened by a `<head>`, as a plain nested section. Selected paragraph text becomes the heading, as with Heading; otherwise it asks for the text.
- Inserted inside an existing `type="subsection"` div, the new subsection is a sibling of it rather than a child, so a run of subsections stays at one level. Heading is unchanged.

### AI punctuate: no more merging with the next paragraph

- AI punctuate on a selected paragraph merged it with the following paragraph. The selection-scoped match treated the `</p>` right after the last selected character as a Kanripo line wrap and dropped it. The scoped match now takes an opt-in `keep_end_boundary` flag, enabled for AI runs only, because the paragraph-aligned import path relies on adjacent matches rejoining.
- The fallback retry used when a scoped match fails no longer reflows the whole juan for a selection, which could also merge paragraphs outside it.

### Kanripo gaiji: project table and ids kept through vectorising

- New project-level table, `gaiji-overrides.json` at the project root, mapping `KRnnnn` to a character. The bundled KR-Gaiji charlist is blank for about two thirds of entries (3,565 of 5,254), and lossy (a normalised variant) for another 706. The Kanripo importer now applies the table ahead of the charlist, so those gaiji import as text instead of images. Values must be one code point or a bracketed IDS; anything containing markup is dropped.
- New context-menu action **Set Kanripo gaiji character** on a Kanripo gaiji: saves the entry to the table and replaces every occurrence in the open document.
- New **Apply gaiji table to project…** in the Kanripo menu: replaces matching gaiji across all project files. It takes a Time Machine snapshot first, uses the live text of the active file, and skips other open tabs with unsaved changes (reported, so they can be saved and re-run).
- Vectorised gaiji now keep their Kanripo id as `<mapping type="kanripo">KRnnnn</mapping>` on the `<charDecl>` glyph (identical images share one glyph and carry every id), so the context-menu action and the project-wide command work on them too. A glyph declaration left with no references is removed. Files imported before this have no mapping; the TEI Lite inline-`<graphic>` form has nowhere to hold one.

### Editor: the Asian font setting now applies to documents without language tags

- The **Asian font** setting only reached elements tagged `lang` / `xml:lang` as zh, ja or ko, so documents without language tags (Kanripo imports, for one) ignored it and drew Han text, including Extension B+ characters, in whatever fallback font the OS chose. That produced characters that sat off the line or came from a different font than their neighbours. The editor body now uses the Latin fonts followed by the Asian font, dropping the Latin list's trailing generic family so Han text is not captured by it.
- A project stylesheet's root rule (for example `TEI { font-family: Georgia, serif }` in `tei.css`) overrode the inherited stack, because schema CSS is applied to the root element itself, so Han text fell to Georgia and then the OS default serif. The font settings are now also set on the root element with a more specific selector, so they win there while the stylesheet can still style elements below it.

### File explorer: Show in folder

- New **Show in folder** item in the explorer's right-click menu. On a folder it opens that folder in the OS file manager (Finder, Explorer, the Linux file manager); on a file it opens the containing folder with the file selected; on the empty area it opens the project root. It goes through a new `showItemInFolder` IPC that applies the same approved-path check as file reads, so the renderer can only reveal paths inside approved roots.

### Save asked "Save as" for files inside a folder named grognard

- A document counted as a temporary, unsaved one if its path contained a directory named exactly `grognard` anywhere, so any file in such a folder (a checkout called `grognard`, say) asked where to save on every save instead of saving itself. Real temporary documents live at `<temp>/grognard/<timestamp>/untitled.xml`, and the check now matches only that layout.
- The same check guarded the cleanup that deletes a temporary document's parent directory when its tab is closed, so a project inside a `grognard` folder risked having its folder deleted on close. That is fixed by the same change.

### Find: results no longer go stale after the document changes

- Search results kept being reused when the query, scope and options were unchanged, so after the file was reloaded from disk after an external change, or after a `<p>` was turned into a `<head>`, the stored offsets pointed at the wrong text: Visual-mode highlights landed on other words and line numbers were off, and re-running Find or reopening the panel only stepped through the same stale list. Each search now records a fingerprint of every open file it searched. Find, Enter, walk mode, and clicking or stepping through a result compare it with the file's current text and re-run the search when it differs, landing on the same match by index within its file. Files that are not open are not tracked.

### Change Tag menu: filtering, keyboard use, submenu and documentation

- **Typing in the tag filter ranks the results.** Matches are ordered exact name, name prefix, name contains, then description only, so typing `quote` lists `quote` before `q` (whose description merely mentions it). An empty filter keeps schema order.
- **The filter is keyboard-driven.** Typing pre-selects the best match; Arrow Down / Up move through the results (skipping dividers, wrapping), Enter picks the selected tag, Escape closes. The input also no longer lets the surrounding menu treat typed letters as type-ahead, which could pull focus out of the box while typing.
- **A submenu no longer closes when the pointer drifts toward it.** Moving diagonally from an open submenu's row crosses other rows, and switching to them at once closed the submenu under the pointer. Another row now takes over only after the pointer has rested on it for 300 ms; reaching the submenu cancels the switch.
- **Tag documentation opens in a card beside the menu** instead of a hover tooltip below the row, which covered the next item and intercepted clicks. The card follows the selected row, so it appears for keyboard navigation too, after a short pause, and never overlaps the list.

### AI punctuate: no more double punctuation on already-punctuated text

- AI punctuate on a selection that already carried punctuation added marks on top of the existing ones. Both safeguards looked for marks in each segment's Han-only field, which by construction never contains any, so the "this selection contains punctuation" prompt never appeared and already-punctuated segments were never skipped. Detection now reads the segment's punctuated text, limited to the selected range. **Purge punctuation** on a selection had the same blind spot (it always answered "The selection contains no punctuation marks") and works now.
- When the target already has marks, AI punctuate now asks: **Keep existing**, **Purge and re-punctuate**, or **Cancel**. Keep existing sends the AI only the paragraphs that carry no marks (using the same density threshold as fill-gaps, with touching bare paragraphs merged for context) and leaves everything else exactly as it was; purge works as before. Segments span adjacent paragraphs, so this relies on new per-paragraph spans in the Kanripo plugin's segment listing; with an older plugin build, Keep says the plugin needs updating. If everything in range is already punctuated, nothing is sent to the AI.

### Kanripo punctuation: characters outside the BMP (Extension B and later)

- Han characters outside the Basic Multilingual Plane (Extension B through H, such as 𪁺 and 𩿧, now common in Kanripo imports since the gaiji table resolves them to real Unicode) were not recognised as Han by the Kanripo plugin, so they dropped out of the text its punctuation alignment runs on and every Han index after one shifted. The editor also counted string positions in UTF-16 units, where such a character takes two, while the plugin counts code points. Together these threw off selection mapping, per-paragraph ranges and scoped punctuation for any juan containing one.
- The plugin's Han pattern now covers U+20000–U+323AF. Every Han length, slice and offset in the editor's AI-punctuation code (tape rebuild, selection location, segment clipping, chunking, minimum-length checks, the plain-text chunker) now counts code points, so the two sides agree and a surrogate pair is never split. The dormant JSON-anchor fallback was brought in line too, and the Wikisource fetch's Han counter includes these characters.

### Entity database newer than the app: clearer message

- Opening an entity database written by a newer Grognard (for example schema 14 from beta.4 in beta.3, which supports 12) failed with "Entity database schema 14 is newer than this application supports (12)". The message now says the database was created by a newer version and asks the user to update Grognard.

### Source editor: blank gap under the top of the pane

- On deeply nested TEI, Monaco's sticky-scroll header (the pinned `<text>`, `<body>`, `<div>` lines) could be sized to hundreds of pixels of empty space, covering the text below it. Sticky scroll is now off in the source editor.

### Source editor: collapse elements

- The source editor can now fold elements. Fold ranges follow the XML tags rather than indentation, so they work on TEI where long mixed-content paragraphs do not indent with their nesting. Gutter controls are always visible. A close tag on its own line stays visible when its element is folded.
- A collapsed division shows its heading and the number of quotations inside it (for example `日名體 · 13 cit`); a collapsed paragraph shows its quotation count.
- New commands in the editor's right-click menu: **Fold All Paragraphs**, **Fold All Divisions** and **Fold TEI Header**. Monaco's own shortcuts keep working (Cmd+K Cmd+0 folds everything, Cmd+K Cmd+J unfolds everything, Cmd+K Cmd+1 … fold to a level).
- The TEI header is folded the first time a document opens. After that, each document remembers which regions you collapsed, across restarts (restored only where a region of the same name still starts on the same line).
- Single-line elements cannot fold, so each `<cit>` on one line stays open.

### Source editor: toolbar, fold shortcuts and pretty-print

- Source view now has a toolbar (it was blank): **Pretty-print**, **Collapse all** (with a dropdown to collapse only paragraphs, divisions or the TEI header) and **Expand all**.
- **Pretty-print** (also Shift+Alt+F, or Format Document in the right-click menu) re-indents the document as one undoable edit. It is deliberately conservative, because whitespace matters in mixed content: elements that contain text are copied exactly as written, and line breaks are only added between the children of elements the schema says cannot hold text (`div`, `cit`, `teiHeader`…). Where the schema is unknown it only re-indents lines that are already broken. It refuses, with a message, when the XML is not well-formed.
- Fold shortcuts follow VS Code. Already built in: Cmd/Ctrl+Alt+[ and ] fold and unfold the region at the cursor (Ctrl+Shift+[ and ] on Windows), and the Cmd+K Cmd+0 / Cmd+K Cmd+J chords. New: Cmd/Ctrl+Alt+0 folds everything and Cmd/Ctrl+Alt+9 unfolds everything.

## v0.1.1-beta.6

### Upgrade notes

- **Re-import works imported with an earlier version.** A bug in the bridge to the plugins' Python process could replace a Han character that straddled a data chunk with `�` in the imported file (fixed below). Files imported before this release may contain such characters; the damage is in the files, so the only repair is to import them again.
- **Pair this release with the Kanripo import plugin 0.1.3.** The app works with an older plugin, but without 0.1.3 the plugin-side improvements are missing: whole-juan punctuation transfer from Wikisource, commentary notes created from a parallel's brackets, title blocks that put the title and attribution on one line, and the normalisation fix. Works imported before the title-block support (e.g. 山海經) also need a re-import to get their title, byline and heading markup.
- **Behaviour changes.** With _DPM variant table_ selected, compatibility ideographs are now normalised to their ordinary forms (a table error had turned 請, 靖 and 愼 into rare compatibility characters). Wikisource `(四庫全書本)` trees are no longer offered as parallels, since they carry no punctuation.

### AI punctuation: base text is punctuated as runs across interlinear notes

- Interlinear notes cut a work's base text into short fragments (`多桂`, `多金玉有草焉其狀如韭`, `而青花其名曰祝餘` …). Segments under 20 Han were skipped, so in a commentary edition about 40% of the base text (and 20% of all segments, counting notes) was never sent to the model: on the 19-juan Shanhaijing import only 52 of 241 segments in juan 1 were punctuated, with `align_failed 0`, so nothing in the provenance line showed the gap.
- Consecutive base-text fragments with only notes between them are now sent as one passage, in chunks of about 400 Han that never split a fragment, and the result is split back onto the fragments by counting characters (marks go with the earlier fragment; opening brackets with the next). The notes in the passage are passed as context, anchored to the characters they follow, and the model is told never to output them. Each chunk also gets the raw, unpunctuated Han just before and after it as context, so the chunks do not depend on one another and can run at the same time.
- Every chunk is checked: the output must contain exactly as many content characters as went in. A miscount is retried once; a chunk that still fails is left unpunctuated and counted in `align_failed`, so one bad answer cannot shift the rest of the run.
- Commentary notes are atomic and still go to the model one by one, with the 20-Han minimum.
- Fill gaps now also covers short unpunctuated base-text fragments. A run shorter than 20 Han in total is skipped. Headings (`kind: head`) are never targets and always end a run.
- Progress counts model calls instead of segments. The provenance line now says `ai-punct-v4`.

### AI punctuation: parallel requests

- AI punctuation sent its model calls one after another: for the 19-juan Shanhaijing, roughly 950 notes and several dozen base-text chunks, taking several hours. Every call of a juan (one per note, one per chunk of a base-text run) is now an independent task run through a bounded pool, `concurrency` at a time, and put back in document order afterwards. A failure or Stop cancels the requests still in flight and starts no more.
- New AI setting **Simultaneous requests** (0 to 16). 0 is automatic: 1 for a local server (LM Studio, Ollama), which gains nothing from parallel requests, and 6 for a hosted API. Raise it to finish sooner; lower it if you hit rate limits.
- New AI setting **Reasoning effort**. For reasoning models such as gpt-5, a low value (`minimal`, `low`, or `none` for GPT-5.1) answers a task as simple as punctuation much faster. The accepted values depend on the model, so it is empty by default; if the API rejects the value, it is dropped for that run and a warning is logged.
- Rate limits: the 429 retry only existed on the structured-JSON path, and AI punctuation uses plain text, so a 429 there failed the whole run at once. It now retries on every path. A 429 on any request puts all requests on the client into the same cooldown, so parallel workers back off together. The wait follows the provider's `Retry-After` header or "try again in 20ms / 1.5s" hint; for OpenAI the fallback doubles from 1 s instead of the flat 30 s that suited Groq (other providers keep the old wait).

### AI requests: retry on network errors and server errors

- A request that failed at the network level (connection reset, network changed, suspended I/O after sleep) or with HTTP 5xx was never retried; only 429 was. A laptop sleeping mid-import failed every juan still pending, reported only as "Failed to fetch". These now retry with exponential backoff (2 s, 4 s, 8 s, 16 s; up to four retries), never on abort or on a 4xx other than 429. After the last attempt the error says what happened: "Network error reaching the AI endpoint after 5 attempts: …".

### Kanripo import: the computer stays awake during AI punctuation

- The AI branch of the Kanripo import did not take the sleep blocker that other AI runs hold, so a system sleep dropped in-flight requests. The blocker is now held for the whole run, clone included, and released on success, error or cancel.

### Kanripo import: AI inference hint

- The hint under **AI inference** said "Select a work above." even when a work was selected. It now says so only when nothing is selected.

### Kanripo import: title block, notes and paragraphs (needs the matching plugin)

- The import now asks the plugin for a final clean-up (`finalize_body`) once per juan, after whichever punctuation mode ran, and after the editor's AI punctuate and Fill gaps commands. It runs last on purpose: a note that already ends in 。 would look punctuated to the AI step and be skipped. With an older plugin the call is skipped and the body is left unchanged.
- The segment list gains a `head` kind (title block, section heading, colophon). These are never sent to the model, never counted as unpunctuated, and never joined to the base text around them.

### Plugin Python bridge: Han characters corrupted at chunk boundaries

- The bridge decoded every stdout chunk from a plugin's Python process on its own. A pipe delivers arbitrary byte chunks, and a Han character is 3 or 4 bytes, so a character that straddled two chunks became U+FFFD (three of them, for a 3-byte character) in the imported file. On KR1j0004 this silently damaged 30 characters in 8 of 23 juan; two files of the 漢魏六朝百三家集 import carry 35. Every plugin import goes through this path. stdout and stderr are now decoded with a streaming `StringDecoder`, which holds a partial character back until the rest arrives. Re-import affected works: the damage is in the files.

### Kanripo import: a failed juan can no longer go unnoticed

- A juan whose conversion failed was recorded, but only in a mild warning below all the coverage bars, so a partial import looked like a success with a few grey bars. A red alert above the bars now says "N of M juan were NOT imported" and lists each file with its error. The alignment pre-pass no longer skips a juan that converted to nothing: it throws, like the main loop.

### Kanripo import: parallel URL field and Fill all gaps

- The import panel now always offers a **Parallel URL** field with **Fetch URL** (Enter also fetches), whether or not the crosswalk found a match. A Wikisource work index or 卷 page gets the work-index handling; any other page is fetched as plain text. ctext wiki URLs are still refused in the import flow (they need section selection and segmented alignment, which only the editor's punctuate flow has) and the hint says so.
- New **Fill all gaps (N juan)** button above the coverage bars: AI-fills every juan that still has grey, one after another, using the same per-juan fill. A juan that fails does not stop the run; failures are listed together at the end. Stop cancels the run after the current segment.
- After a juan is filled and no grey remains, its parallel-quality warnings ("did not align", "low overlap") are removed: they described the parallel, not the file. If grey remains they stay. The summary count drops accordingly.

### Docs: Kanripo commentary principles

- New `docs/kanripo-commentary-principles.md`: what KRP marks as interlinear commentary is final (its type, position and content are never changed by import, transfer or normalisation); a parallel source may only add punctuation, paragraph breaks and, where KRP is silent, commentary boundaries. Records how each step of the plugin follows this, the checks to keep, and why indentation-based rules are deliberately not built yet.

### Kanripo import: AI inference notice removed

- Choosing **AI inference** showed "Each juan will be punctuated by the AI model after it is fetched." under the options. It added nothing the option name did not already say. It is gone; the two notices that tell you something to act on stay: "Configure your AI API in App Settings first" and "Select a work above."

## v0.1.1-beta.7

### Composed glyphs: black square when the document is in a subfolder

- A character made with the CHHIV glyph composer is saved in the project-level `_glyphs/` folder, but the editor looked for it in a `_glyphs/` folder next to the open document. In a document in a subfolder (for example `imported/kanripo/KR3g0018/`) the image was never found, and the glyph showed as a solid black square (white in dark mode). Glyph images are now looked up next to the document first, then in the project root. The same lookup is used in the translation pane. The glyph palette's preview thumbnails still only look next to the document.

### Entity databases: book-title marks are stripped from names and lookups

- Marks such as 《》, 〈〉 and 『』 (and 「」 when it wraps the whole text) inside a `<title>` are typography, not part of the work's name. They are now removed before a name is looked up (name search, Disambiguate candidates, lookup-and-link, the lookup dialog) and before it is saved to an entity database (new entities, added names, renaming the primary name, and `entities.xml`). `《史記》` and `史記` now find, and become, the same entity. Names already saved with marks in them are not changed, and the mention lists still show the text as tagged.

### Composed glyphs: baseline alignment measured from the font

- A glyph's cell was lowered by a fixed 0.22em to sit with CJK ink, a value tuned by eye against one font; in the current editor font glyphs sat about 0.1em too low. The nudge is now measured: the editor takes the ink extent of a full-square ideograph (國) in the font of the surrounding text and lowers the glyph by that amount (0.12em if the font cannot be measured). The same measurement is used in the translation pane. `--lw-glyph-baseline-shift` on `body` still overrides it, but no longer has a built-in default. This supersedes the 0.22em default described under 0.1.0-beta.1.

### Entity names: invisible characters are ignored (#52)

- Zero-width characters, BOMs and soft hyphens (U+FEFF, U+200B, U+200C, U+200D, U+2060, U+00AD) could end up inside a saved entity name, for example from the placeholder TinyMCE seeds into empty tags. The name then never matched the cleaned document text, so tag bomb skipped the entity and a search by name missed it, with no visible difference. They are now removed together with book-title marks wherever a name is saved or looked up, and from the names tag bomb indexes. Name search also ignores them in rows saved earlier, so existing contaminated entities become findable without editing the database.

### Anchors: compound end boundary is snapped (#44)

- `createCompoundAnchor` computed a snapped end offset and then returned the raw one. The end is now snapped like the start (to just after the last searchable character before the boundary), so it no longer lands inside collapsed whitespace. A boundary at the end of the text node is kept exact, because applying a wrapper requires the span to bound its last component entirely.

## v0.1.1-beta.8

### Imports: Kanripo, CBETA and Daozang run as background jobs

- An import no longer lives in its dialog. Starting one hands it to the main process and closes the dialog; closing the dialog, or switching files, does not stop it. One job runs at a time and the others queue. A second import of a work that already has an unfinished one is refused.
- Each juan (or CBETA section) is written to disk as soon as it is finished, and the explorer and the juan's header entities are updated in batches while the job runs. A juan written again after **Retry** replaces its file instead of getting a `-2` name, and is reloaded if it is open.
- The state of every job is saved in the app's data folder, one record per job. Nothing is written into the project for it. A record does not contain the API key or the texts the job was started with: those texts are saved once in a separate file next to it, and the key is not saved at all. Opening a project lists its unfinished jobs as paused, and **Resume** takes the AI settings the app has at that moment. Quitting while a job runs asks whether to pause it and waits until the pause is saved; closing the last window on macOS no longer stops a running job.
- A panel in the bottom-right corner shows each job with a progress bar, the juan done out of the total and a rough time left. It lists the running, flagged and waiting juan (finished ones are only counted; **Show all** lists everything), and has pause, resume and cancel (cancel asks first), **Retry** and **Accept** for a juan that needs attention, and **Review next**, which opens the next flagged juan; a chip brings you back to the list. A juan is flagged when its punctuation transfer covers less than 85% of it, when it has a quality warning, or when something failed while processing it.
- Pause and Cancel take effect at once: the running Python call is stopped instead of being waited for, the juan that was running starts again after Resume, and a cancelled job has stopped before the next one begins. Pausing used to leave that juan marked as running, so it was never imported.
- A job only stops by itself for something that blocks all of it: a rejected API key, a quota or rate limit, a full disk, or the spending cap. A model error counts as one of these only when the provider's HTTP status says so (401, 402, 403, 429), not when a number in the message looks like one. A system notification is sent when a job finishes or is blocked.
- AI punctuation: a work stops after its first juan, which is written like the others, so you can check it. The panel then shows how many tokens that juan used and what the rest would use, and **Resume** continues. Tokens are counted from what the model reports. Give the provider's prices per million tokens to see a cost and to set a spending cap; the cap is applied after each juan has been recorded. You can also choose how many juan are punctuated at once, and the computer is kept awake while an AI import runs.
- The progress sent to the window no longer carries the job's large texts and is sent at most four times a second.
- Python calls that can legitimately take long are no longer killed after five minutes: CBETA `convert`, and the Kanripo punctuation transfer and alignment calls, now have twenty.
- The Python bridge used by AI punctuation can be supplied by the main process, so the same code runs in the dialog and in a job.

### Imports, panel and explorer fixes

- Background CBETA imports failed on every juan with "DOMParser is not defined": the job runs in the main process, which has no DOM. The TEI wrapper now uses `@xmldom/xmldom` there.
- "Start in background" failed with "An object could not be cloned" when a file was open, because the settings sent to the main process held live editor state. They are now converted to plain data first (`toPlainJobOptions`).
- The progress panel appeared only while a file was open, because it belonged to the editor, which does not start without one. The project page now shows it when the editor is not running.
- Typing in the explorer's Rename and New folder boxes lagged in large projects: each keystroke re-rendered the whole file tree. The text now lives in the dialog.
- The generated `_glyphs` and `_gaiji` folders are hidden in the explorer.

## v0.1.1-beta.9

### Imports no longer duplicate authors and works

- Each import minted a fresh entity for an author the project already had, whenever no entity carried the header's authority id (for example the Wikidata id). The project copy of an entity can lose ids central does not hold, because the mirror sync overwrites it with central's content, so the same person was created again on every import: 13 × 郭璞 and 11 × 陸德明 in one project. The import now falls back to an exact name match when no entity carries any of the header's ids, then reuses the entity and attaches the id.
- The Find Person dialog's "This record matches several entities" warning was this bug showing: the lookup found every copy sharing an authority id and asked which to link.

### Central synchronisation keeps project-only authority ids

- The first time a project entity is paired with an existing central entity, central's content replaced the project copy, which stripped authority ids only the project had. Those ids are now attached to central first. An id whose type central already holds with a different value is left alone as a genuine conflict.

### Lookup recognises entities in your own database by authority id

- The lookup dialog found your own entities only by an exact match on an active name. Searching 郭景純, a courtesy name that is rejected on the entity, returned only the Norbert row, with no CEDB/PEDB badge, even though both carry the same Norbert and DILA ids. Auto-tagging already resolved such a hit through its authority ids. The dialog now looks up your own database by the ids of the external results, so the entity is merged into the row, badged as yours and linked directly, whatever name was typed.

### Database viewer shows both keys

- The detail card now shows the project key (what documents carry in `@key`) and the central key on separate lines. Browsing the central database previously showed only the central id, which looked like the wrong key.

### Find: a jump that cannot reach its hit now says why

- Clicking a project-wide find result that could not be located in the file did nothing and said nothing. After the retries give up, the console now logs `[find-jump] could not reach the hit` with the stage that failed (file not active, no content, editor not ready, or locating the hit), the offsets and the point where the editor DOM walk broke. This is diagnostic only; the cause of the unreliable jumps is not yet fixed.

### Character composer: Break apart

- Type a character into the new "Break apart a character" box and press Enter or click the button: its components are loaded into the layout square, nested where the decomposition nests, ready to edit (謀 → 言 + 某). The data is the CHISE IDS index already bundled for the composer's "is this already encoded" check, read in reverse.
- A character that cannot be broken apart (a basic component, or one the data has no entry for) is reported and leaves the composer unchanged.
- A character with several decompositions on record (丟: ⿱王厶, ⿱一去) loads the first and lists all of them as chips; clicking one loads it.
- Components that have no Unicode character of their own are left empty, with a note saying how many.

### IDS index: Ext G, H and I

- The bundled IDS index (used by Break apart and by the composer's "is this already encoded" check) now includes Ext G, H and I: +9,590 entries (4,917, 4,056 and 617). cjkvi-ids stopped updating in 2019 and has none of them, so they come from CHISE's own `IDS-UCS-Ext-G/H/I.txt` (`build-ids-unicode-index.mjs` now takes several files). Entries whose component has no Unicode character (`&CDP-…;`, 153) are left out, and four entries use the new Unicode 15.1 operators ⿼⿽⿾⿿, which the composer's layouts do not have, so they report as not breakable.
- One entry with a stray `[O]"` suffix in the old data was cleaned.

### Default Han font: BabelStone Han

- BabelStone Han is now bundled whole, as a 9.4 MB WOFF2 (Arphic Public License, which allows redistribution; notice and licence text included), and is the default Han font in the interface, the Visual editor and the Source editor. Ideographs, including all of Ext A–I, draw the same on every machine; before, they depended on the fonts installed. Latin, kana, Hangul and punctuation keep their usual fonts, and the Tibetan stack is unchanged.
- The font is fetched and decoded the first time Han text is drawn (about 1.7 s on a fast Mac, longer on slow hardware), showing a fallback font until then.

### Character composer: radicals take the form their position calls for

- A radical typed in full is now drawn in the form its position calls for: 言 on the left of 謀 is drawn as 訁, 金 as 釒, 人 as 亻, 水 as 氵, 示 as 礻, 糸 as 糹, 竹 on top as 𥫗, 艸 as 艹, and so on (33 rules over 25 radicals). Before, the full 言 was squeezed into the left box. Only the drawing changes: the saved IDS still reads ⿰言某, so 謀 is still recognised as an existing character.
- The rules are generated, not hand-written (`scripts/build-radical-forms.mjs`): for each radical family, they count which form the CHISE IDS and GlyphWiki's own glyphs use in each position over 77,561 characters, and a rule is written only when one form accounts for at least 90% of at least 10 characters (or 80% of at least 30). A variant is never swapped for the full form, simplified forms (讠 钅 饣) are never chosen automatically, and compatibility ideographs are never targets.
- Under each box that was changed, a small line says "drawn as 訁 · keep 言" (and the reverse, "full 言 · use 訁 here"), so it is one click to draw the character as typed.
- A "Next form" button next to Break apart cycles the selected box through every form of its radical, including the simplified ones (言 → 訁 → 讠 → ⻈ → 言) and sets it to exactly that character.

### Schema: `<respStmt>` allowed inside `<bibl>`

- A citation such as `<bibl><respStmt><persName key="#guo-pu">郭璞</persName><resp>注</resp></respStmt><title>江賦</title></bibl>` no longer fails validation against TEI All. Stock TEI allows `<respStmt>` only inside `<biblStruct>`; Grognard's merged schema now allows it in `<bibl>` too. Project schemas are regenerated automatically the next time the project opens.

### `<respStmt>` and `<resp>` in citations: add them from the tag popup

- `<respStmt>` is no longer greyed out in the Wrap and Insert popups wherever the schema allows it. TEI can never approve it by content alone (a `<respStmt>` needs a `<resp>`, and `<resp>` is only valid inside a `<respStmt>`), so it is now selectable whenever the schema lists it for that position; add the `<resp>` and name inside it afterwards.
- Inside a `<bibl>`, `<respStmt>` and `<resp>` now sit on the line, without the line breaks and 1em left margin that `tei.css` gave them, so 郭璞注 reads as part of the citation.

### Formatting is checked earlier

- Staged files are now formatted by Prettier on every commit (a pre-commit hook using lint-staged), so unformatted files, including generated ones, no longer reach CI.
- In CI the formatting check now runs first, so a formatting slip fails in seconds instead of after the test run.

## v0.1.1-beta.10

### Character composer: radical forms in the existing-character search, and Break apart fills once

- Typing 業刀 now finds 𠟪, the character it is, instead of only offering to draw it. The search for an existing character compares the radicals by family, so 刀 and 刂 (or 言 and 訁, 水 and 氵) are the same radical. An exact match still wins, and if two different characters would match once the radical forms are ignored, none is suggested.
- Break apart fills the boxes only while the composer is empty. A later split leaves what you typed alone and shows the new character's decomposition with its components, which you can click to copy; picking a decomposition still loads it into the boxes. Clear the boxes and the next split fills them again.

### Kanripo import: built-in gaiji equivalents

- The 56 Kanripo gaiji equivalents established for the GuoPu corpus now ship with Grognard, so those characters import as text rather than images in any project. They sit between the project's own `gaiji-overrides.json` (which still wins) and the bundled KR-Gaiji charlist, and they are never written into the project file.
- A table value written as an IDS string in square brackets, such as `[⿰言某]`, is now looked up in the Unicode IDS index at import time and becomes that character when one exists (謀 here); otherwise it is left as written. "Apply gaiji table to project" uses the same merged table.
- The built-in table grew from 56 to 205 entries: gaiji in 前漢書 and 爾雅注疏 identified against the Wikisource text and checked against the images, and from 山海經, in four batches (49, 35, 41 and 23), and one from the project table (KR2112).

### Glyph sizes are written with a unit

- The size of a vectorised glyph's SVG, on its `<charDecl>` entry, was written as a bare number (`width="30"`). TEI requires a unit there, so every such `<graphic type="normalized">` failed RelaxNG validation; it is now written in pixels (`30px`). Files written before still read correctly.

### Kanripo import: paragraphs, 註疏 entries and structure

The last step of an import (and `finalize_body` run over a file already in the project) now also does the following. Han characters and page breaks are never changed.

- **Manuscript lines are joined.** Kanripo's Siku files end every physical line with `¶`, so a sentence was split into several `<p>`s mid-way. A run of paragraphs that stop short of a sentence end is joined, provided the text there is punctuated: a paragraph ends on a terminal mark or on a closed note (unless a comma comes before that note), the parallel-punctuation `<seg>`s and page breaks are not text, title lines never join, and unpunctuated stretches are left alone. The 考證 (collation notes) keep one paragraph per source line, since their lemma and comment run together.
- **註疏 entries.** In 爾雅注疏 and similar works, each 經 entry is now one paragraph with its 注 inline, followed by one paragraph holding its 音義 and 疏. A 注 never starts a paragraph, and nothing but paragraph boundaries moves when the layout is applied. The notes carry `subtype="zhu"`, `"yinyi"` or `"shu"`. A 音 that had been swallowed by the previous note is returned to its 義, and plain 注 text before 音義 becomes a note.
- **Valid juan structure.** A `<byline>` followed by a `<head>` is wrapped in an `<opener>`, and what follows the `<trailer>` (the 考證) goes in a `<div type="kaozheng">` beside a `<div type="text">`. Both are needed for the juan to validate.

### Kanripo import: □ placeholders are filled from the reference text

- Kanripo writes `□` where its own text had a character it could not encode (旭旭、□□憍也). After the parallel punctuation passes, each run of `□` is now looked up in the reference text as its context before, the right number of characters, and its context after (at least 7 Han characters, 2 on each side), and filled when every match agrees. A gaiji or another `□` in the context matches any character. A run that matches nothing, or matches differently in different places, stays as it was. The import result reports `placeholders_filled` and `placeholders_left`, and a new `fill_placeholders` operation runs the same step on a file already in the project.

### Find and XPath: search history

- Both panels have a history button (a clock) at the end of the search field. It lists the last 50 searches, newest first, each with the options and scope it was run with (Aa, .*, scope) and, for Find, the replacement it was used with. A search is recorded when it runs, and a replacement when Replace or Replace all is used with it; running the same search again moves it to the top instead of adding a copy.
- Choosing an entry puts it back in the panel: the text, the options, the scope, and (Find) its replacement. An entry with no replacement clears the Replace box, so a replacement left over from another search is never paired with the restored find. Nothing runs, and the previous results are dropped, so a restored query cannot be applied to hits from the one before. Entries can be removed one by one or all at once.
- History is kept on this machine (`localStorage`), separately for Find and XPath, and is not tied to a project.

### Source → Visual: the caret stays where it was

- Switching from Visual to Source already put the cursor in the same place; the other way round it landed at the start of the document. Leaving Source mode now maps the Source cursor back to the Visual editor (the element it is in and the character within it) and places the caret there, scrolling it into view. This works whether or not the Source text was edited: after edits the document is reloaded, so the caret is placed once the reload has finished.
- The Source editor reported its cursor at the very end of the document when you left it, so there was nothing to carry over. Syncing the editor to a new buffer replaces the whole text, which in Monaco leaves the cursor at the end of the inserted text. The sync now puts the selection back at the same offsets when it is the same document (a different document still starts afresh). The warning logged when no caret can be found now also says what last moved the Source cursor (`lastCursorChange`: the scholar, code, or a content change).
- The caret is placed with the same element lookup the location bar uses, which also finds a root element the editor has wrapped, instead of requiring it to be a direct child of the editor body. When the caret still cannot be placed, the console now says why (`[caret-restore] …`) instead of leaving it at the start of the document without a word.
- A cursor inside a tag goes to the start of that element (or the end of the one a closing tag closes). A cursor outside the body text (the XML declaration, or the teiHeader, which the Visual editor does not show) leaves the caret where the editor puts it. If the Source edits are discarded on the way out, the caret is not moved, because the cursor position no longer applies.

### Tabs: the mouse wheel scrolls the tab row

- With more tabs open than fit, turning the mouse wheel over the tab bar now scrolls it left and right (a sideways trackpad swipe works too). At either end the wheel is left alone, and nothing changes while every tab fits. Pinch-zoom gestures are ignored.

### Source mode: changing tabs no longer collapses the side panels

- Entering Source mode collapsed both side panels, and it did so every time, including when it was entered for you: changing tab re-opened the document in Source mode (or put a tab back in the mode it was last in), which closed Find and the explorer you had open. Now only choosing Source mode yourself, with the Source button or the XML editing entry, collapses them. Changing tabs, opening a file that has to open in Source mode, and restoring a tab's Source cursor leave the panels as they are. (Opening such a file used to collapse the panels as well; it no longer does, so close them yourself if you want the full width.)

### Find and replace: `\n` and `\t` in a regex replacement

- With the regex option on, `\n` in the Replace box inserted the two characters `\` and `n`. It now inserts a new line, `\t` a tab and `\r` a carriage return, alongside the capture groups `$1`, `\1` and `#1`. A backslash before anything else is left as typed, and `\\` is one backslash, so `\\n` gives a literal `\n` (`\\1` still means a backslash followed by group 1). The hint under the Replace box lists them. Without the regex option nothing is interpreted, as before. The same replacement rules are used by purge in the auto-tagging tools.

### Tabs: the open document is easy to find

- The tab of the open document is now filled with the theme's primary colour (the dark teal of the Database Window button in light mode, a light teal in dark mode) with matching text, against flat tabs with dimmer text. It has a small corner radius, not the button's pill shape, so it still reads as a tab. Before, only the text colour changed, which was hard to see among many tabs. The weight stays the same, so selecting a tab does not move the ones beside it, and the close button takes the tab's text colour. The dirty mark (`*`) and the changed-on-disk mark (`↻`) are unchanged.

### Tag edges: typing, Delete and arrow keys (issue 40)

- At the edge of an inline segment (a name, a note, a quotation) the caret just outside the closing tag and the caret at the last character inside it are the same pixel, so typed characters sometimes landed on the wrong side. Typing, and an IME commit, is now placed on the side the caret was on when the key went down.
- Forward Delete at the first character inside a tag removes that character and leaves the caret inside the tag, instead of letting the caret slip out and the next character land before the tag. It removes a whole character (a base with its variation selector, a Tibetan stack, a letter with its accent), not a single code point, so nothing is left orphaned.
- Arrow keys make one stop between the two positions at an inline edge: the arrow that enters a segment lands on its first (or last) character, and the next one leaves it. Paragraphs are not stepped, and a bar on the left of the first character marks the inside position, with the existing glow marking the outside one. Right-to-left text is not handled.
- Leaving the end of a segment now takes one arrow press, not several. The last character inside a tag, the text just after it and the first character of an inline tag that follows with nothing between them are one caret position on screen; the arrow now steps past all of them. A bar on the right of the last character marks the inside end, mirroring the one on the left of the first.
- Copying or cutting part of a tag's text (some characters inside a `<seg>`, say) now gives plain text. The browser used to put the whole `<seg>` on the clipboard, so pasting it elsewhere brought the tag and its `xml:id` along, duplicating the id.
- Commentary notes (`<note type="comm">`) no longer show a "comm:" label in front of the text; they are already green.
- The planning note `docs/tag-boundary-navigation-planning.md` now says what the code does: the three-position navigator it describes was removed in June, and this is a smaller two-position version.

### Import jobs: pausing at the moment a juan starts

- A pause (or cancel) that arrived while a Kanripo import job was saving its state, just after marking a juan as running, still started that juan, so the pause was not honoured until the juan finished, and in a test it never completed (a CI failure in `importJob.test.ts`). The job now checks again after the save and puts the juan back to pending instead of starting it. The CBETA and Daozang importers did not have this gap.

## v0.1.1-beta.11

### The validation panel no longer opens by itself

- The validation panel opened on every validation result, valid ones included, so in Source mode it came back after every edit and every save, even when the document was valid. Three kinds of run now stay quiet and leave the panel as you left it: the validation that runs as you type in Source mode, the one the panel schedules ten seconds after a change, and the check made when you save or leave Source mode. Their results still reach the markers in the margin and the status bar.
- The panel still opens when you choose Validate, and when a save or leaving Source mode is blocked (the XML is not well formed, or the schema rejects it), because the message points you to it.

### Source editor: the minimap keeps a steady width

- Monaco sizes its minimap as 120 characters at the editor's font size, so it was about 120 px wide at a small Source zoom, a large strip of the pane, and 45 px at a large zoom. It is now 50 characters, a steady 50 px at every zoom, drawn as colour blocks instead of characters, which is lighter on long files and clearer for Chinese.

### Find and XPath: the Custom scope starts in the open file's folder

- Choosing the Custom scope with an empty path now fills it with the folder of the open file (the project folder if no file is open), instead of leaving a blank field that reported "Folder path is not accessible".
- A small folder button inside the right end of the path field opens the system folder picker, starting at the current path. A folder chosen this way can be searched even when it lies outside the project. This applies to both the Find and XPath tabs.

### Reloading a file changed in another program keeps your place

- Choosing Reload after another program changed an open file used to send you back to the top. Source mode now keeps the cursor and the scroll position. Visual mode keeps the cursor and realigns to the text that was at the top of the view, so it still lines up when the outside change added or removed lines above it.

### Visual mode: moving the cursor no longer marks the document as modified

- Every key press in the Visual editor marked the document as modified, including the arrow keys, Home, End, Page Up and Page Down, and a bare Shift, so simply moving around left an unsaved-changes mark on a file whose XML had not changed. Keys that only move the caret or the selection, and the modifier, Escape and function keys, no longer count as edits. Typing, Backspace, Delete, Enter, Tab and input-method entry still do.

### Lint: no more warnings in CI

- The linter reported 568 warnings on every CI run, which hid anything new. It now reports none, and `--max-warnings=0` makes any new warning fail the build.
- Our own code was fixed rather than silenced. One was a real bug: saving project metadata used a stale list of open tabs. The translation pane now also re-reads the project source language when it changes.
- The code inherited from the original LEAF-Writer no longer warns about explicit `any` and undescribed `@ts-expect-error` comments (about 540 warnings); the rules stay on for our own apps.
- The Linux CI and release jobs are pinned to Ubuntu 24.04, ahead of the `ubuntu-latest` move to Ubuntu 26.

### CI: Windows arm64 builds cache the installed dependencies

- Installing dependencies took 14 to 20 minutes on the Windows arm64 runner, even with the npm download cache warm, and decided the length of the whole pipeline. That build now restores the installed `node_modules` from a cache keyed on the lockfile, and only runs `npm ci` when there is no cache or the restored tree fails a check. Other platforms and release builds are unchanged.

### Update progress in the bottom bar

- Downloading an app update now shows a small progress bar at the bottom right of the editor, next to the other background indicators: "Downloading update 0.1.2 · 37%", then "Update 0.1.2 ready" once it is downloaded. Updates install the next time you quit the app, so there is no separate installing step; the ready message says so in its tooltip and can be dismissed. A failed download clears the bar, and a window opened mid-download shows where it stands.

### CI: native Intel macOS runner and automatic retries

- The Intel macOS build in CI now runs on a native Intel runner (`macos-15-intel`) instead of being cross-built on an Apple silicon one, as the release workflow already did.
- A new workflow re-runs, at most twice, the CI and release jobs that failed without ever getting a runner. Jobs that started and failed are not retried.

### Tag Appearance: colours by attribute value

- Each tag row in the Tag Appearance panel now has a rules button that opens a sub-list of attribute rules. A rule gives one attribute value its own highlight and text colour, so `seg[type=lemma]` can look different from other `seg` elements. Rules are saved in `schema/tag-colors.json` under keys such as `persName[type=author]`; existing files load unchanged, and a rule overrides the plain tag colour on the elements it matches. The tag-label pills follow the rules too.
- The sub-list suggests rules from the project's stylesheet: exact `tag[attr='value']` selectors in the CSS named by the project's `schema.css` become one-click "+ attr=value" chips. Rules can also be added from the attributes and values found in the project.

### Undo and Redo include tag colour changes

- Changing a tag's colours, or adding or removing an attribute rule, in the Tag Appearance panel can now be undone and redone with the rest of your edits. In Visual mode they are undone in the order you made them, so typing after a colour change is undone first. A colour-picker drag counts as one step. In Source mode, recent colour changes are undone before text edits. Switching projects or loading a document clears the colour history.

### Add attribute popup (Alt+Enter): pre-filled name, completion, arrow keys

- The attribute name now starts with the one you added last on the same kind of tag, or the last one added anywhere if the schema allows it here. It is selected, so typing replaces it, and the list of attributes stays complete until you type.
- Values are ranked with those starting with what you typed first, and the schema's allowed choices are offered after the values already used in the project. The typed text is no longer inserted at the top of the list.
- In the value field, Up and Down move through the suggestions, Tab completes to the highlighted one, and Enter uses a suggestion only when it was picked with the arrow keys; text you typed stays as typed. The highlighted row scrolls into view in both lists.

### Move a tag's boundaries from the keyboard

- Alt+Shift+←/→ (Ctrl+Option+←/→ on Mac) moves a boundary of the tag at the caret by one character: whichever of the opening and closing boundaries the caret is nearer to, or the one it is touching when it sits just outside the tag. The opening boundary grows to the left and shrinks to the right; the closing boundary grows to the right and shrinks to the left. The caret stays just inside the boundary that moved, so repeated presses keep moving the same one.
- A character is a whole user-perceived character (a base with its accent or variation selector, a Tibetan stack), and a neighbouring inline tag is taken in or pushed out whole, never split. Nothing happens at the edge of the parent, next to a block element, or if the tag would be left without a visible character. Each press is one undo step.

### Drag a tag's boundaries with the mouse

- With show-tags on, press on a tag's opening or closing label and drag: the boundary follows the pointer one character at a time, under the same rules as the keyboard move (Alt+Shift+←/→). Hovering a label shows a resize cursor. A neighbouring inline tag is taken in or pushed out whole, and nothing happens at the edge of the parent, next to a block element, or if the tag would be left without a visible character. The whole drag is one undo step, and a press that does not move is still an ordinary click.
- Hold Alt to grab a narrow band at either end of a tag's text instead, which also works when the labels are hidden. With nested tags that start at the same place and labels hidden, Alt grabs the innermost one.
- Left-to-right horizontal text only.

### Add attribute popup (Alt+Enter): focus, current value, faster value list

- Committing or cancelling the popup now puts the caret back where it was and refocuses the editor, so you can keep typing at once.
- The value field starts with the attribute's current value on the tag (for instance an existing `xml:id`), selected so typing replaces it. Before, it was empty, and pressing Enter would have removed the attribute. The suggestion list stays complete until you type.
- The value list shows at most 50 suggestions, best matches first, with a "+N more" line. Attributes such as `corresp`, with thousands of values in a project, no longer make the popup slow to open. No suggestions are offered for `xml:id`, since ids are unique.

### Folder navigator: faster expand and collapse

- Expanding or collapsing a folder no longer re-renders every row in the tree, which made folders with many files lag. Only the rows whose own state changes are redrawn, and rows scrolled out of view are skipped by the browser.
- Folders now open and close instantly, without the height animation, and rows no longer show a click ripple.

### Insert existing glyph: thumbnails for composed characters

- Characters made in the character composer now show their image in the "Insert existing glyph" palette. It looked for the image only next to the open document, but composed glyphs are stored in the project's `_glyphs/` folder, so for any document in a subfolder the thumbnail came up as "?" and the glyph could not be picked for reinsertion. It now also looks in the project folder.

### File navigator: system keyboard shortcuts

- On macOS the file navigator follows Finder: Return renames the focused item, ⌘O or ⌘↓ opens it (a folder expands), ⌘↑ moves to the parent folder, ⌘Delete deletes it and ⌘⇧N makes a new folder. With the file tree focused, ⌘O opens the focused item instead of the Open Project dialog; everywhere else it still opens a project.
- On Windows and Linux it follows Explorer: Enter opens, F2 renames, Delete deletes, Ctrl+Shift+N makes a new folder and Alt+↑ moves to the parent folder.
- Backspace and a bare Delete on macOS no longer delete files, since neither does in Finder. A new folder made from the keyboard goes inside the focused folder, or beside the focused file.

### Glyphs that lose their registration in the header

- A character from the composer (or a pasted image character) could stop drawing, and vanish from "Insert existing glyph", when the document's `<charDecl>` entry for it went missing from the header; the text still held `<g ref="#chhiv-…"/>`. Such glyphs are now drawn, and listed in the palette, from their file in `_glyphs/` (beside the document or in the project folder).
- Saving now adds a `<charDecl>` entry back for any `<g ref>` that has none, when its SVG is found in `_glyphs/`, so the reference no longer dangles in the saved file.

### Compose character: marinaMoji-style three-column composer

- The Compose dialog is now laid out as Construct (layouts and an editable IDS box that accepts `LR日月` as well as `⿰日月`), Examine (character details and a Components catalogue) and Discover (break apart, find characters containing given components with stroke filters, and your project glyphs).
- Character details come from a bundled Unihan-based table: pinyin, meaning, strokes, radical, Japanese readings, old and new forms, and clickable variants. The Unicode notice ships with the data.
- "Adjust layout…" lets you drag and resize the component boxes of the outer layout by hand, or type their numbers. A hand-tuned layout skips the Unicode and GlyphWiki matches, since it no longer matches the standard form.
- Find containing no longer builds a multi-second index the first time: it warms up in about 0.2 s and answers in milliseconds. Stroke filters wait for the character table to load instead of returning nothing.
- Project glyph tiles are drawn only when scrolled into view; pasted or imported glyphs without KAGE data show their saved SVG instead of their id.
- A `<g ref>` whose id has no `<charDecl>` entry is now styled and drawn from `_glyphs/`, and its test was updated to match.

### Find panel: results refresh when you save

- Saving a document while the Find panel has results now re-runs the search, so the listed matches no longer point at stale locations. The match you had selected stays selected, and the editor does not move.

### AI settings: temperature saves, and OpenAI reasoning models work

- The temperature in the AI settings is now saved when you leave the field or press Enter (limited to 0–2). Before, it was only kept by "Establish connection", and the field rewrote what you typed, turning an emptied field into 0.
- The default temperature of 0.1 no longer breaks OpenAI's reasoning models (gpt-5 and the o-series), which only accept their default. It is left out of requests to them, for translation and entity glosses alike. Any other model whose server answers that it won't take a temperature is retried without one, and remembered until the app restarts.

### macOS full screen: no empty corner

- In full screen on macOS the title bar no longer keeps the space it reserves for the window buttons, which move to the hidden menu-bar strip there, so the tabs start at the left edge. It returns when you leave full screen.

### File navigator: rename in place

- Renaming a file or folder now happens in its row in the navigator, as in Finder, instead of in a pop-up. The name is pre-filled (a file's extension is left unselected); Enter or clicking away confirms, Esc cancels, and a name that is taken or invalid keeps the field open to fix. The renamed item stays focused.

### Hidden commentary notes keep their marker, and the editor UI is protected from project CSS

- With notes hidden, commentary notes (`type="comm"`) left an empty gap instead of their note marker. A rule that removes the "comm:" label was also removing the marker; it now applies only to notes that are shown.
- The few rules that hold the hidden-note marker together now sit in a protected CSS layer (`grognard-ui` in `editor.css`) that a project's own CSS cannot override, `!important` included. Colours, fonts and the icon remain open to project CSS.

### Compose character: waits until each box holds a character

- The composer no longer starts building while a box still holds Latin an IME has yet to turn into a character, two characters (a binome typed to reach one of them), or half of a glyph id. It builds once every box holds one Chinese character (or radical or stroke), or the id of a glyph already in the project.

### Source mode: Option/Ctrl+arrow jumps by punctuation in Chinese and Japanese projects

- In Source mode, Option+Left/Right (Ctrl+Left/Right on Windows and Linux) now moves to just before the next or previous punctuation mark or line break, as in the visual editor, and Shift extends the selection. It applies to Chinese and Japanese projects only; other projects keep the editor's usual word jump.

## v0.1.1-beta.14

### Find: clicking a project-wide result lands on the hit

- Clicking a project-wide find result often opened the file without reaching the hit, or highlighted other text a little earlier in the document. Results carried character offsets into the text they were found in, but the jump read them against different text: unopened files were searched on disk, while opening one rewrites it (schema paths made absolute, header normalised), and open files hold the editor's re-serialised XML. Open files are now searched as their tab holds them, and when the text a click lands in still differs from the text searched, the jump finds the same match again (the nth hit in that file) instead of reusing stale offsets.
- Hits inside entity notes could not be reached at all, because the editor wraps those notes in a folding element the jump did not look through. It now does.

### Punctuation transfer keeps ctext and Wikisource section headings

- A ctext wiki parallel's section headings were fetched but thrown away, so after a punctuation transfer the juan had no heading where ctext shows one. The fetch now keeps the page's rows with their headings, and the transfer inserts each as a `<head>` before the paragraph it introduces (only at a paragraph boundary, and never twice when the juan already has that heading). Needs the updated Kanripo import plugin.
- The same held for Wikisource: its section headings (e.g. 太平御覽's 日下, 日蝕, 晷) were flattened into line breaks on fetch. Each 卷 now keeps them, and the transfer adds them from the 卷 matched to the juan. Where the juan already has the heading as a line of its own, as the SBCK 太平御覽 does, that line becomes the `<head>` in the juan's wording. A heading whose section begins in the middle of a juan paragraph is left out rather than misplaced. Juans punctuated earlier only gain headings when the transfer is run again.
- A Wikisource page with a single topic has no section heading in its text; the topic is in the page header (太平御覽/0003: 天部三　日上). The header line is now read too: the 部 becomes a chapter-level heading and the topic a section inside it. Pages built on the `{{header2}}` template no longer leak their navigation line (previous/next 卷, work title) into the parallel text.
- For juans punctuated before this, the Kanripo import plugin's `scripts/add_parallel_headings.py` adds the headings without re-running the transfer: it fetches each juan's Wikisource page and changes only `<div>`/`<head>`. It is a dry run by default; `--write-dir` writes the changed files to a separate folder to diff and copy back.
- Further 太平御覽 cases. From about 卷100 the Wikisource header writes the 卷 before the 部 (`卷一百四十一．皇親部七`); the 卷 is dropped so the 部 heading matches the juan's own line. Where the import joined a heading to its section's first entry (`知人上《尚書》…`), the heading is split off into the `<head>`, with any note that follows it, but only when the rest opens like the section's first line in the source, so a one-character heading cannot take a real line's first character. Juans that open with a list of their section names (卷86) no longer get their headings on those lines. Heading text from the reference is escaped, so a composite written `<耒君>` (卷824) no longer breaks the XML. Across all 1,001 juans the backfill script now adds 6,450 of 6,701 headings; most of the rest begin mid-paragraph. The script caches page HTML rather than parsed rows, so a parser fix applies without fetching again.
- New option, off by default: **Split paragraphs to place headings that start mid-paragraph**, in the Kanripo import dialog under the alignment mode, and `--split-paragraphs` in the backfill script. Where the import ran a section into the paragraph before it (太平御覽 卷726: 蠡卜, 虎卜, 雞卜… inside one paragraph), the paragraph is split at the heading, which is found by its characters followed by text that opens like the section's first line. It splits only directly inside a `<p>`, never in a note or a tagged name, and never places a heading the juan already has. On 太平御覽 this brings the backfill to 6,596 of 6,701 headings; `--report FILE` lists the other 104 with the heading before each and the start of its section, for placing by hand (mostly variant characters or a heading worded differently in the juan). Whole-work imports now also pass a ctext parallel's headings to the transfer; only single-juan transfers did.

### Opening a document: faster, and measurable

- Switching to a document no longer spends most of its time checking the schema. Building the editor view asked, for every element, whether the schema lets it contain text, and each answer searched the whole schema again. The answers are now kept per schema. On `tei_all` with a 太平御覽 juan, a tab switch fell from 400–550 ms to about 130 ms on a fast Mac; slower machines should gain proportionally more.
- Each document open is now timed: tab switch, file reading and preparation, schema checks, building the editor view, and the panels that react to the new document, plus any long pauses after it. Development builds log a `[load-trace]` summary; every build keeps the last ten in DevTools as `window.__grognardLoadTimings`, so a slow machine's timings can be copied and compared.

### Compose character: opens without freezing

- Drawing a glyph built a fresh copy of the whole bundled component set (about 229,000 entries) every time, roughly 0.4 s per glyph, so the dialog froze while its project-glyph thumbnails drew: about 5 s for a project with 12 composed glyphs, before a box could be typed in. Components are now looked up as a glyph needs them; the same 12 thumbnails draw in about 5 ms, and the SVG is unchanged.
- The GlyphWiki match index (30 MB) now loads after the dialog appears instead of before it, so the first open of a session does about half the work it did (about 0.45 s instead of 1.1 s on a fast Mac). GlyphWiki matches show in the preview once it has loaded.

### Database window: a compact table and resizable columns

- The entity list is now a table with one line per entity and a column for each field: name, romanization, dates, authority ID, author, administrative level, sub-type. **Columns** chooses which to show; the choice is remembered for each entity type. Name is always shown, and each type starts with the columns that suit it (for a person: name, romanization, dates, authority). Click a column header to sort by it, and again to reverse; entities with no value in that column stay at the bottom either way. Shift-click and **All** select in the order shown.
- Sorting is fast on large databases: about 25 ms for 10,000 entities and 140 ms for 50,000. Typing in the search box filters the sorted list without sorting it again.
- The list, the record, and the notes column can be resized by dragging the dividers between them, or from the keyboard: Tab to a divider, then the arrow keys (Shift for larger steps, Home/End for the smallest and largest). The notes column folds away to a narrow rail. Widths are remembered. In a window too narrow for them, the notes column and then the list give way so the record stays readable, and widening the window restores them.
- Database maintenance (backfill, auto-clean, scans, harvest) has moved from the right-hand column to the top of the **Issues** review. The right-hand column now holds only the notes for the selected entity. The note loads once the selection settles, so moving quickly through the list does not load a note for every row passed.
- Search: a regular expression now also matches when the plain-text search finds nothing (for example `^王`). Before, the expression was only tried on the plain-text results, so it could never find more.

### Database window: a reading card for the open record

- The record now opens as a reading card instead of the comparison layout: a large name with its romanization, one line of dates and dynasty or nationality, and only the sections that have something in them. Typed names are labelled lines (Courtesy name 字, Art name 號, Dharma name…), with family and given names, any further romanizations, and names stored without a type listed too. The merge review in **Issues** keeps the comparison layout.
- Dates keep the qualifier stored on the record (b. ca., fl., active) and follow the date format set for the interface language: in Chinese or Japanese, 前551～前479年, 生於約276年, 没於1616年. Tibetan has no date format of its own yet and uses the English one.
- Names keep their language tag, so Japanese names are drawn with Japanese glyph shapes and Tibetan names with a Tibetan font and enough line height for stacked letters. Lists use 、 when every value is Chinese or Japanese (kana-only names included), the shad when every value is Tibetan, and a comma otherwise. The Tibetan separator is provisional until a reader of Tibetan confirms it.
- Authority IDs open their public page: Wikidata, CBDB, DILA, VIAF, and now BDRC and NDL name authorities. Others stay plain text.
- Name types now have Japanese and Traditional Chinese labels, and "Romanization" and "Translation" are labelled in every interface language.

### Entity database: each authority ID stored once

- A record could list the same Wikidata or VIAF ID twice, once bare (`Q13544596`) and once as a web address (`http://www.wikidata.org/entity/Q13544596`), and the Database window showed both. The older XML entity database stored most IDs both ways, and importing it into the current database kept both; creating an entity, merging two entities, and saving a place's source entries could add a second spelling too. Every one of these now stores a Wikidata ID as its Q-number and a VIAF ID as its number, and keeps one row per ID.
- Existing databases are cleaned up the first time this version opens them: duplicate IDs in a record are merged into one, keeping an active one where there is a choice, with any place date ranges carried over. Changed records are marked as changed, so the cleanup reaches synced copies. After this, older versions of Grognard can no longer open the database; update every computer that opens a synced database.

### Database window: where an entity appears in the project

- Above the notes, the Database window now lists every passage in the open project tagged with the selected entity (every element whose `key` is the entity's project key). Each line shows the file, the element, and a short snippet of the passage. Click one to return to the editor with that passage highlighted. If the file has changed since the list was built, the passage is found again in the file as it is now.
- The first lookup in a session reads each project file once and notes which entities it mentions. After that, a lookup re-reads only files that changed on disk and files that mention the entity, so moving from record to record stays quick. The search waits until the selection settles, so arrowing through the list does not start a search on every row, and it runs only while the list is visible, not with the notes column collapsed or in **Issues**. Long lists scroll smoothly, and a file with thousands of passages no longer freezes the window.
- Snippets read as the text does: no spaces are added between Chinese, Japanese, or Tibetan words, and a line break that only wraps the XML is dropped. Long snippets are cut between whole characters, so a rare Han character or a Tibetan stacked letter is never split. Each snippet keeps the passage's `xml:lang`, so Japanese is drawn with Japanese glyph shapes and Tibetan with a Tibetan font.
- A central-only record explains that it has no project key; this message is now translated into Japanese and Traditional Chinese.

### Database window: resizable columns, no file tabs, clearer layout

- Table columns can be resized: drag the edge of a column heading. Double-click the edge to give the column its automatic width back. From the keyboard, Tab to the edge and use the arrow keys (Shift for larger steps), or Delete to reset. Widths are remembered.
- The file tabs are hidden in the title bar while the Database window is open, since they belong to the editor. They come back when you return to the editor.
- A thin vertical line now separates the table, the record card, and the notes column.
- Authority chips have even spacing on both sides: the database icon no longer touches the chip's left edge.

### Database window: edit a record in place

- **Edit** on the record card (or `Cmd/Ctrl+E`) turns it into a compact form: primary name, romanization, every name type, dates, description, and work type or subtype. Each field saves itself when you leave it or press Enter; Escape puts back the value from before you started. A small note shows Saving… and Saved. Nationalities, places of origin, roles, noble titles, and authors are shown but not yet editable.
- `Cmd/Ctrl+Z` in a field you have not changed undoes the last saved field of this record; press it again to redo. In a field you are typing in, it is the field's own undo. `Cmd/Ctrl+Up` and `Down` move to the previous or next record from the list or the form. Enter, Escape, and these shortcuts do nothing while a Chinese or Japanese input method is composing.
- Years accept full-width digits and the forms people type in Chinese and Japanese: 276年, 前221, 公元前221年, or 221 BCE. Anything else is refused with a message instead of clearing the date. Work dates and floruit dates can now be BCE, and existing BCE dates stay BCE when you edit them.
- Clearing a name removes only that name, never the primary name or the same text under another type. Changing a courtesy name keeps where it came from. When a rename lands on a name the record already has, the authority's copy is kept, and a name from an authority that you remove is remembered as removed, so a later harvest does not add it back.
- Names in the form keep their language, so Japanese and Tibetan are drawn in the right fonts, and the inputs are tall enough for Tibetan stacks. Language names in the translation picker, and the work-date qualifiers (not before, not after, ca.), are translated.
- The sidebar's name, romanization, and description now save when you leave them, and Enter saves them. Save appears only while authority assertions are waiting; otherwise the button reads Close. Escape in the description restores it without closing the dialog, and a failed save is reported.

### Database window: edit dynasties, places of origin, and offices

- In the edit form, a person's dynasties, places of origin, and offices (Roles) are now one row each, with an empty row at the end to add another. Type in a row to change it, clear it to remove it, and use the empty row to add one. Each row saves when you leave it, and `Cmd/Ctrl+Z` undoes the last change.
- Changing the text of a row keeps where it came from (an authority such as CBDB, or the XML). If the row was linked to an office or dynasty record or carried a reference, the link is cleared, since it named the old text.
- Adding or renaming to a value the list already has shows "This is already in the list" and keeps what you typed. Undoing the removal of a row that came from an authority brings that row back, with its source, rather than a copy of your own.
- The rows use the language of the record's primary name, so Japanese office titles are drawn with Japanese glyph shapes. Screen readers announce each row separately ("Roles 2") and the empty row as "Add to Roles".
- In Traditional Chinese, "Place of origin" now reads 籍貫 instead of 出生地, which means birthplace.

### Database window: review authority data value by value, and preview curation

- The record card ends with a **From authorities** section listing each value imported from an authority such as CBDB or Wikidata that is still waiting for review: a name, a date, a description, coordinates, an office, and so on. Accept or reject each one with ✓ or ✗, as in the editor's database sidebar. The same value from two authorities is one line, with both sources shown. **Show rejected values** lists what you rejected, each with Restore. Only fields that make sense for the record are listed: a place has no birth date.
- The edit form shows Birth and Death only for people, and dates only for works and offices. Places, organizations, and things have no date fields.
- **Backfill** and **Auto-clean** now show what they will change before writing anything. Each change has a checkbox, ticked to start; untick any you don't want, or use Select all / Select none, then Apply. Only the ticked changes are written. Unticking a record that Backfill would create also drops every change to that record. Auto-clean writes exactly the list you saw and skips any name that changed in the meantime.
- Preview lines are in your interface language, dates follow its format (前551年 in Chinese and Japanese), merges name the records instead of their IDs, and long previews scroll smoothly.
- Changing the text of an office, dynasty, or place of origin that came from an authority now makes it yours, so unlinking that authority no longer removes your correction.

### Database window: names one row at a time, with authority review in the edit form

- The edit form no longer shows a blank field for every name type. It lists only the names the record has, each with its type, and one empty row to add another. In a type field you can type to filter the list or scroll it, and a record can have several names of the same type. Types show their local term in Chinese, Japanese, and Tibetan projects, such as Courtesy name (字). A translation also asks for its language.
- The edit form now shows authority badges beside names, the description, dynasties, places of origin, and offices, with ✓ to accept and ✗ to reject a value that is still waiting. Values without a row of their own there, such as dates, titles, and authority IDs, are in the **From authorities** list at the end of the form, along with what you rejected. Before, choosing Edit hid all of this.
- Changing the type of a name changes only that row, not the primary name or the same text under another type.
- A dynasty, place of origin, or office stored more than once is now one row in the edit form. Changing, clearing, accepting, or rejecting it applies to every copy.
- Importing no longer stores a Norbert dynasty twice. Most people with a dynasty had two copies of it, written under two spellings of the source.
- **Auto-clean** now lists duplicate dynasties and places of origin already in the database, so you can merge them after checking the list. Your own and accepted values are kept, and the same value from two different authorities is left as it is.
- The Database window now says **Nationalities** where it said Dynasties, as the editor's database panel does.
- The record card shows which authority each name, nationality, place of origin, role, and description came from, and keeps showing it after you accept the value. Before, accepting emptied **From authorities** and left no sign of the source on the card.
- The **Auto-clean** preview has one checkbox for each kind of change, such as duplicate nationalities or role links, so you can apply one kind and leave the rest.

### Database window: link roles and nationalities to records

- A role can be linked to an office record, or left as text. In the edit form, the link button searches the office records or creates one, and a linked role shows the record beside it. Click a linked role, in the form or on the record card, to open the office, and use **Back to** to return.
- **Auto-clean** lists roles whose stored reference names an office record, so you can link them after checking the list. A Norbert or CBDB number is used only when that office has the same name as the role. New imports link these roles themselves.
- Merging two offices moves the roles linked to the one you drop onto the one you keep.
- Nationalities can link to organisation records. In the edit form, pick a record or create one; on the record card a linked nationality opens it. **Auto-clean** lists one line for each nationality name, which makes the organisation record if there is none and links everyone with that name. A link you remove is not proposed again, and new imports link to a record with exactly the same name.

### Database window: link places of origin to place records

- A place of origin can stay as text or link to a place record, and a linked one opens it from the record card.
- Typing a place of origin offers your place records and the places the installed CBDB, CHGIS, and DILA packs know by that name, with level, dates, and description; those that existed in the person's lifetime come first. Choosing an authority place makes the record. Press Enter to keep what you typed as text, or create a new place.
- Places of origin that carry a CBDB, DILA, or Wikidata ID are linked automatically on import. For those already in the database, **Auto-clean** lists one line for each place. A name alone never links a place, and a link you remove is not proposed again.
- The authority's ID is kept when a place is linked. This upgrades the database format, so older versions of Grognard can no longer open the database.
- **Place origins by name**, in the database maintenance panel, handles places of origin that are only a name. They are grouped by name and nationality, the largest groups first. Pick a place for a group from your records or the authorities (with a map), untick the exceptions, and link everyone else at once, or keep them as text. You can undo the last decision.
- XML export now records which place, organisation, or office each value is linked to, and import and sync restore the links. Links you removed stay removed. Importing XML also links places of origin by their authority ID.
- In the Database window's edit form, the full name no longer shows authority badges, and family names now show them when the same authority gave the full name and the given name.
- Where authorities agree on a value, one accept or reject now settles it for all of them. Dates, coordinates, descriptions, and administrative levels keep their authority badge after you accept them.
- On a record, a value still waiting for review (a name, nationality, place of origin, role, description, administrative level, or coordinates) now has accept and reject beside it, instead of appearing a second time in the list below. The record's full name no longer shows authority badges.
- In the character composer, **Next form** now also offers the shapes GlyphWiki draws a character in inside other characters, such as 虎 with the long bottom stroke that wraps the part it holds (as in 𧆰), those used in the selected box's position first. The IDS keeps the plain character.
- The character composer has a **Normalise** switch. On (the default), any spelling on record finds the existing character, so ⿰豸者 gives 豬. Off, only a character's main decomposition does, and other spellings build a new glyph.

### Attributes panel and Split Tag fixes

- **Split Tag** now cuts only at the caret. In an element with tagged text inside it, it used to split at every inner tag and leave those tags outside; it could also miss the caret altogether after earlier edits.
- After **Split Tag** the caret stays in the second half, so attributes edited next go to that half. Releasing the keys used to move it back into the first.
- In the Attributes panel, the attribute-name list (and fixed value lists) for a new attribute can be typed into as soon as you Tab to it. Tab or Enter takes the highlighted match.
- A value typed in the Attributes panel is now written when you press Enter or leave the field, not while you type, so it can pass through an ID that is already taken. A refused value stays in the field after Enter so you can correct it.

### Image characters and TEI validity

- Characters that exist only as images now come out of a Kanripo import as `<g ref>` with a `<charDecl>` declaration, which standard TEI accepts. The background import had been leaving them as `<graphic>` inside `<g>`, which it does not. An import now flags any it cannot convert.
- Image characters inserted in TEI Lite documents and translations now give their width and height in `px`, as TEI requires.

### Find across tags

- In the Visual editor, **Find** now searches the text as it reads, so 祈䎶用魚 is found even when one of those characters is tagged. A note in the middle of a phrase is skipped over, and notes are searched on their own. Replace still leaves matches that cross tags alone; Source mode searches the XML as before.

### Character composer layout

- **Adjust layout** now reaches every component, including those inside a nested layout, such as the upper and lower halves of the right side in ⿰氵⿱𡗗幸.
- Better default spacing for 氵 on the left, which now takes its left-hand shape, and for 𡗗 (the top of 泰), whose long strokes now reach down beside the part below.

### Source mode

- Going back from Source mode to the editor reopens the side panels that switching to Source closed.

### Moving through tags from the keyboard

- With a whole tag selected, as after clicking it in the location bar, **Ctrl+Option+←/→** (Alt+Shift+←/→ on Windows and Linux) now moves its closing edge. Add Shift (Ctrl on Windows and Linux) to move the opening edge.
- **Ctrl+Option+↓** (Alt+Shift+↓) selects the containing tag, such as the `<p>` around a `<seg>`, and **↑** goes back in.

### Clicking at the end of a tag

- A click just after a tag now puts the cursor outside it, as a click just before one already did. A click on a tag’s first or last character stays inside.

### Colours for tags with attributes

- In the CSS panel, a **+** on a tag that has attributes adds a colour rule for one of them, either for **any value** (`//seg[@ana]`) or for one value (`//seg[@type="definition"]`). A tag can carry several rules, listed under it. An exact-value rule wins over an any-value one.

### Find: dismissing the highlighting

- In the Visual editor, **Esc** now clears Find’s highlighting, and so does editing: typing, deleting, pasting or changing a tag. Your search and results stay in the panel, and choosing a result highlights it again. The caret and selection stay where they are.

### Attributes panel: long values wrap

- A value field in the Attributes panel now grows to show a long value, wrapping at spaces, so `#lem-a #lem-b` is readable in full. Enter still commits the value.

### Merge and split from the keyboard

- **⌘G** (Ctrl+G) joins the element at the cursor, or the selected tag, to the previous sibling of the same name, which keeps its attributes; those of the second are discarded. Whitespace and empty elements such as page breaks between them go inside; anything with text between them stops the merge.
- **⌘⇧G** (Ctrl+Shift+G) splits at the cursor, like **⌘\\**, on keyboards where the backslash is awkward to reach.

### Fixed: switching to Source mode dropped `<encodingDesc>`

- Switching from Visual to Source mode no longer removes `<encodingDesc>` from the header, so saving afterwards keeps `<classDecl>`, `<projectDesc>`, `<editorialDecl>` and the rest. Only the `<appInfo>` save stamp and `<charDecl>` used to come back. Visual-mode validation now checks `<encodingDesc>` too.
- The switch also no longer rewrites `<publicationStmt>` (which could remove the publisher, date and others when it held a `<p>` as well) or `<language>`. Visual-mode validation now sees both as they are in the file.
- Opening a file no longer rewrites them either, or wraps loose text in `<sourceDesc>`. Older headers such as `<language>English</language>` are now left as written.

### Fixed: editing metadata could remove other metadata

- Editing the source description, applying a source profile to a folder, or linking authorities after an import no longer rebuilds `<biblStruct>`. Only the fields that changed are written, so publisher, place, series, identifiers, `<respStmt>`, author ids and other markup stay.
- A File metadata or project metadata edit no longer rewrites unchanged fields or removes a `<publicationStmt>` paragraph or structured element.
- The teiHeader order repair keeps comments.
- New setting, off by default: **Tidy the TEI header when opening a file**. It adds `@ident` to recognised language names, wraps loose text in `<p>`, and puts the publisher first, adding an empty one if there is none. The only thing it removes is a completely empty `<p/>` in `<publicationStmt>`.

### Wrap in the last tag from the keyboard

- **⌘/** (Ctrl+/) in Visual mode wraps the selected text in the tag you last wrapped text in, with the same type, without opening the tag list. It only does so where the schema allows that tag, and says so otherwise.
