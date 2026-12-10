# Database window: read, edit, curate

**Status (2026-12-10):** Draft. **Phases 1 (browse chrome), 2 (reading card), 3 (corpus occurrences), 4 (edit mode), 5 (repeatable rows), and 6 (curation previews) are done.** Active redesign of the shipped Database window. The window already lists, searches, and displays entities (V0–V4 in [entity-database-viewer-planning.md](entity-database-viewer-planning.md)). This doc is about how that window should feel in daily scholarly use. Companion to [entity-fast-entry-planning.md](entity-fast-entry-planning.md) (spreadsheet-style bulk edit; deferred to phase 7 here).

## 1. Why this doc exists

The Database window is the place to consult a person, place, text, or other entity outside the XML editor. Phase 1 moved maintenance into the Issues review and turned the entity list into a compact table. Phase 2 replaces the open record with a reading card: empty sections are hidden, date qualifiers are kept, and authority ids that have a public page open outward. The merge queue still uses the comparison card. Phase 3 lists every tagged passage of the selected entity in the right column and opens the editor on the one you choose. Phase 4 adds Edit on the centre card: one field saves itself, and the last saved field can be undone. Phase 5 edits a person's offices, dynasties, and places of origin one row at a time. Phase 6 lists the writes Backfill and Auto-clean would make, and saves them only after Apply.

Two activities are different, and they need different presentations of the same record:

- **Consultation** — who is this, and what do we know?
- **Editing** — how quickly can one field be entered or corrected?
- **Curation** — how is the database as a whole made more consistent?

Guiding principle:

> Read like a biographical dictionary. Edit like Zotero. Curate like a database. Navigate like a hypertext.

The visual target is a dense desktop scholarly application. The existing dark petrol accent stays. Improvements come from typography, hierarchy, keyboard interaction, and removing containers, rather than from a dashboard treatment.

## 2. Two surfaces, one store

Grognard already has two entity screens. They must not grow a second data model or a second save path.

| Surface         | File                                                         | Job today                                                                                                                                                   |
| --------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database window | `apps/commons/src/desktop/databaseWindow/DatabaseWindow.tsx` | Browse and read. Notes autosave. Scans, harvest, and merges run here.                                                                                       |
| Editor sidebar  | `apps/commons/src/desktop/sidebar/SidebarDatabaseTab.tsx`    | The real entity form: typed names, date qualifiers, authorities, explicit Save. Also the place that can jump the XML editor to mentions of the open entity. |

Both read `EntitySummary` (`packages/cwrc-leafwriter/src/autoTagging/entityOps.ts`) and write through `EntityStore` methods such as `sqliteUpdateNames`, `sqliteSetUserDate`, `sqliteUpdateDescription`, and `sqliteSetNote`. The sidebar's `saveEdit` batches those calls behind one Save button. The window's note editor already calls `sqliteSetNote` on its own, about a second after typing stops.

Editing inside the window must call those same store methods. Copying the sidebar form into the window would mean two forms to keep in step.

## 3. Where the window stands today

### 3.1 Layout

Three columns in `DatabaseWindow.tsx`. The left and right panes are resizable, and the right pane collapses to a rail. Widths and the collapsed state are stored in `databaseViewPrefs.ts`.

| Column | Default                                | Contents                                                       |
| ------ | -------------------------------------- | -------------------------------------------------------------- |
| Left   | 440px, minimum 220                     | Virtualized entity table (`react-window`)                      |
| Centre | Flexible, at least ~280 while dragging | `EntityReadingCard` in detail mode, or the issues review queue |
| Right  | 300px, minimum 200, or a 28px rail     | Occurrences, then notes (`EntityNoteEditor`, which autosaves)  |

Backfill, Auto-clean, Run scans, and Harvest sit at the top of the Issues pane, including when the queue is empty. Opening a record returns the centre to the card.

### 3.2 List

Each row is one text line (`DATABASE_ENTITY_ROW_HEIGHT` is 32). Cells are separate: name, romanization, dates, authority, authors, administrative level, and sub-type. Name cannot be hidden. The visible set is remembered per entity kind in `databaseViewPrefs.ts`, along with the kind filter and the last-opened entity. Clicking a column header sorts the current list for the session; empty values stay last. `databaseEntityLabel` still builds the old one-line string for tests; the table does not use it.

Shift-click and Command-click multi-select already work. That selection is what Backfill scopes to.

### 3.3 Centre card

The open record is `EntityReadingCard`. It is a separate presentation from `EntityCompareCard`, which the Issues queue still uses for side-by-side review (em dashes, highlights, and accordions stay there).

The reading card shows a large primary name, romanization, and one subtitle: the date line, then the first nationality for a person. Empty sections are absent. Every other name is a labelled line (`name_types` strings such as “Courtesy name (字)”): family and given names, romanizations after the first, and untyped names under “unclassified”. Each name keeps its `lang`, so Japanese names get Japanese glyph shapes and Tibetan names a Tibetan font and a taller line. Lists use 、 when every value is Chinese or Japanese, the shad when every value is Tibetan (provisional, pending review by a reader of Tibetan), and a comma otherwise.

Birth, death, and floruit qualifiers come from the same active assertions the sidebar edits. Dates follow the project's date-format settings for the interface language (`dateFormatSettings`), so Chinese and Japanese read 前551～前479年 and 生於約276年. Tibetan has no date-format bucket yet and uses the English one. Authority chips call `authorityLookupUrl` and `openExternalUrl`; an id with no public page stays plain text. Project and central keys are captions. Corpus passages are listed in the right column, above notes. Edit replaces the card with a compact form. Each field saves when you leave it. On a person, offices, dynasties, and places of origin are one row each, with a blank row to add one. Noble titles and authors stay as text.

### 3.4 Search

The window already searches as plain text first. The query is folded (so romanization and case do not have to match exactly) and matched as a substring against names, romanization, project key, and id. A regular expression is tried only when that substring finds nothing. The sidebar search is the other way around: the box is compiled as a regular expression immediately. The window should grow an explicit regex toggle rather than inherit the sidebar's default.

### 3.5 Maintenance, already two behaviours

| Action               | What it does now                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Run scans, Harvest   | Build a review queue and switch the centre pane to Issues: Prev/Next, Accept, Skip, Mark intentional, and a side-by-side merge with a choice of which record to keep. Accepted fixes stay local until Save & exit. |
| Backfill, Auto-clean | Look the writes up and list them. Apply writes that list; Cancel writes nothing. An empty list has no Apply button. Concordance refresh stays off this selected path.                                              |

Harvest already lists project XML files and reads them. The occurrence list uses that same walk, looking for the selected entity's project key.

### 3.6 What the record already holds

`EntitySummary` already carries typed `nameEntries`, family and given name, `startYear` / `endYear`, work-date precision, nationalities, `placesOfOrigin`, `roles`, `nobleTitles`, authorities, description, subtype, place coordinates, and per-value provenance (`origin`, `source`, `status`: see [entity-data-provenance.md](entity-data-provenance.md)).

Roles, dynasties, and origins are string lists. The reading card prints them with a comma join and hides a list that is empty. Edit mode shows one row per value. Pointing an origin at another entity is a later slice: `sqliteSetOriginReference` can store a reference, and this slice does not offer that. Roles are not references.

There is no field-definition object that a reading card, an edit form, and a table could share. Person, place, and work branches are handwritten in `EntityCompareCard` and handwritten again in the sidebar.

## 4. Target layout

Keep three columns. Change what they are for, and how much room each one gets.

| Column | Consultation                                                             | Editing                       | Curation                                                |
| ------ | ------------------------------------------------------------------------ | ----------------------------- | ------------------------------------------------------- |
| Left   | Search, sort, select                                                     | Same list, still visible      | Same list; multi-select feeds bulk actions              |
| Centre | Reading card                                                             | Compact form                  | Review queue (already the Issues pane)                  |
| Right  | Authorities, provenance, relationships, occurrences, notes. Collapsible. | Same context, still available | Summary of issue counts, then the existing review tools |

All three columns resizable. The right column collapsible, so a wide reading card is the default and maintenance is one step away.

Cleaning has left the permanent sidebar (phase 1). Scans, harvest, and merges stay the Issues pane. Backfill and Auto-clean list their writes and save them only after Apply. They live at the top of Issues, not beside the open record.

## 5. View and edit are different presentations

View mode is not a disabled copy of the form.

**View.** Large Chinese primary name, romanization, a short biographical line (dates with their qualifier, a role or a dynasty when present). Empty sections omitted. No per-section borders. Authority identifiers open the external record. Notes and descriptions render as Markdown when they are Markdown. Later, the card can be copied as Markdown, HTML, or plain text. Person, text, and place may eventually use different reading templates (biography, bibliography, gazetteer) on top of the same fields. The first template is the person card; the others wait until the person card is the one we actually read.

**Edit.** Compact, predictable, keyboard-driven. Every field is present, empty or not. Labels in a narrow fixed column; values use the rest of the width. Section headings and a horizontal rule, not an accordion around each group. Tab commits and moves on. One field saves itself. A small "saving" indicator replaces the Save button for that field. Undo starts as "undo the last saved field," not as a full history of the database.

The sidebar form remains the editor used while tagging. It should gain the same per-field save once the window has it, so the two screens do not diverge. That follow-through is part of phase 4, not a separate project.

## 6. Phases

Do 1–3 before adding fields or a new curation workspace. Phase 3 is ahead of the original sketch because the file walk already exists and it is what makes the window a research tool.

### Phase 1 — Browse chrome

**Status: Done (2026-12-10).**

**Change.** Compact list rows. Separate, optional columns (for a person: name, romanization, dates, authority; remembered per entity kind in `databaseViewPrefs`). Resizable columns and a collapsible right column. Move Cleaning off the permanent sidebar into the existing Issues entry.

**Impact.** High. Local to `DatabaseWindow.tsx`, `databaseEntityLabel.ts`, and `databaseViewPrefs.ts`. The list stays virtualized; row height drops because the row is one text line, not because virtualization goes away.

**Done when.** A person row is about one line tall and can show dates in their own column. Dragging a divider changes column width. Opening a record does not show Backfill and Auto-clean beside it. Issues still opens the current review queue.

### Phase 2 — Reading card

**Status: Done (2026-12-10).**

**Change.** A consultation layout for the selected entity, starting with persons. Hide empty sections. Show the date qualifier the sidebar already stores. Render typed names as labelled lines (courtesy name 字, art name 號) rather than `(courtesy)` chips. Authority chips open outward. Drop accordions and fieldset borders in this layout. Keep `EntityCompareCard` as it is for the merge queue, where the em dash and the highlight are the point.

**Impact.** Very high. This is the screen used every time a record is opened.

**Done when.** Guo Pu's card reads as a short biographical entry. An empty noble-title section is absent. A CBDB or Wikidata id opens that record. The merge review queue still uses the comparison card.

### Phase 3 — Occurrences

**Status: Done (2026-12-10).**

**Change.** Above notes, list every passage in the open project whose `@key` equals the selected entity's project key. Each row names the file, the element, and a short snippet. Choosing one leaves the Database window and opens the editor on that passage. The window unmounts when you leave it, so a host in the project editor performs the jump. A central-only record explains that it has no project key. Authority chips stay on the reading card. Only the open project's files are scanned. The first lookup in a session reads every project file once and records which `key` values each holds; later lookups re-read only files whose modification time or size changed, plus the files that hold the key. The list is virtualized and scans only while it is visible. Snippets keep the passage's `xml:lang`, add no spaces to Chinese, Japanese, or Tibetan, and are cut between whole characters.

**Impact.** High. This is the hypertext step.

**Done when.** From Guo Pu's record, every tagged passage in the open project is listed, and one of them opens in the editor on that passage. A central-only entity with no project key explains that, instead of showing an empty list with no reason. Cross-project aggregation for a central database stays out of scope, as in the viewer plan.

### Phase 4 — Edit mode, autosave, keyboard

**Status: Done (2026-12-10).**

**Change.** A view/edit switch on the centre card. Edit mode writes one field through the existing `EntityStore` methods, plus an in-place rename (`sqliteRenameNameByText`) so a courtesy name keeps its origin. Autosave with a discreet indicator. Undo of the last saved field. Keyboard navigation inside the form.

**Sidebar.** Primary name, romanization, and description save when you leave the field, through the same writers as this window. The Save button remains only while authority assertions are queued, and it writes only those acceptances. Name type, dates, and work type already saved on their own and still do.

Shortcuts, checked against [keyboard-shortcuts.md](keyboard-shortcuts.md). Several of the first-draft bindings are already global and must not be reused as-is:

| Intended action        | Draft binding      | Conflict                                                                                                           |
| ---------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Focus entity search    | Cmd/Ctrl+F         | Global Find                                                                                                        |
| Create entity          | Cmd/Ctrl+N         | Global New File                                                                                                    |
| Undo last field edit   | Cmd/Ctrl+Z         | Global editor undo. Inside the database window, undo should be the field undo while a database field is focused.   |
| Toggle view/edit       | Cmd/Ctrl+E         | Free in the shortcut list today. Use this only while the database window is focused.                               |
| Previous / next entity | Cmd/Ctrl+Up / Down | Safe if scoped to the database window.                                                                             |
| Duplicate entity       | Cmd/Ctrl+D         | Do not ship in this phase. Duplicating a person copies authority links and corpus keys; that needs its own design. |

Field keys, only while a field in this window is being edited:

| Key             | Action                                                     |
| --------------- | ---------------------------------------------------------- |
| Tab / Shift+Tab | Commit the field and move                                  |
| Enter           | Commit a single-line field                                 |
| Escape          | Cancel the in-progress edit and restore the previous value |

**Input methods.** Enter, Escape, and the arrow keys must not commit a field while a Chinese or Japanese input method is still composing. Composition is signalled by `isComposing` on the keyboard event (and by `compositionstart` / `compositionend`). Saving a half-composed string is a data bug, not a polish item. Test with a CJK input method before calling this phase done.

**Impact.** Very high, and the first phase that touches save behaviour. Notes already autosave; this phase extends that pattern to structured fields.

**Done when.** Changing a courtesy name does not require a Save button. Escape during composition does not write. Undo restores the previous saved value of that field. Both surfaces call the same per-field writers. The sidebar Save button remains only for queued authority assertions, as recorded above.

### Phase 5 — Repeatable fields, then links

**Status: Done (2026-12-10).**

**Change.** Roles, dynasties, and origins become rows with an add control, in both view (joined or listed, empty hidden) and edit (one row per value). Names already work this way in the sidebar (`EntityNamesAccordion`); the window's edit mode should use that pattern rather than a new one.

**Sidebar.** Unchanged. A dynasty or an origin is still added there from the authority lookup, and Roles still only accepts or rejects. The Database window is where the text of these rows is added and edited.

**Linking.** Not in this slice. An origin stays plain text. `sqliteSetOriginReference` remains available for a later slice that can point one origin at a place. A role is not a reference, and a comma-separated string is not a link.

**Impact.** Very high for data entry. The row UI is in place. Schema work for linking a role, or for pointing an origin at a place, waits.

**Done when.** Adding an office does not mean editing a comma-separated string. An origin stays plain text. Linking an origin to a place is recorded above as a later slice.

### Phase 6 — Curation previews

**Status.** Done (2026-12-10).

**Change.** Leave the Issues queue (scans, harvest, merge) as the curation workspace. Backfill and Auto-clean list the writes they would make. Apply writes that list. Cancel writes nothing.

- Backfill: which fields will be added, from which authority, before apply. Apply replays the stored operations and does not look the authorities up again.
- Auto-clean: before-and-after values, before apply. Apply is the existing auto-clean writer.

**Deferred.** A count of duplicates and missing links, and any further bulk toolbar, wait. The Issues chip already shows how many findings a scan produced. Further bulk actions belong on a toolbar that appears when more than one row is selected, not on the reading card.

**Impact.** High. The review queue itself does not need to be reinvented.

**Done when.** Auto-clean and Backfill show the proposed writes and apply only after confirmation. Scan and Harvest still open the current queue.

### Phase 7 — Table mode

Not in this redesign's first implementation. [entity-fast-entry-planning.md](entity-fast-entry-planning.md) is the spec for a keyboard-driven grid (type, Enter, next row, paste from a spreadsheet). Build it after phases 1–4, so the grid and the card share selection, filters, and the per-field writers.

A full field-schema engine is not a prerequisite for the reading card. It becomes worth extracting when the grid is started, so person columns and place columns are not handwritten a third time. `EntitySummary` remains the row. Kinds simply leave some columns unused.

## 7. Explicitly out of scope

- A second entity form that does not call `EntityStore`.
- Restyling the merge comparison card into the reading card. They are different presentations and both stay.
- Cross-project backlink aggregation for central-mode databases.
- Automatic refresh of an authority cache when the upstream record changes.
- Copy-as-Markdown/HTML, entity-specific gazetteer and bibliography templates, and duplicate-entity, until the person reading card and edit mode are in use.
- Replacing the sidebar while a document is being tagged. The sidebar stays; it shares writers with the window.

## 8. Open questions

- **Which authority URL pattern** each id type uses. Resolved for phase 2 by reusing `authorityLookupUrl`: Wikidata, CBDB, DILA, VIAF, BDRC, NDL (name authorities), and any value that is already an `http` address open outward. Other types stay plain text.
- **Snippet length and tagging** for occurrences. A passage may be a `persName`, `placeName`, or another element. The list should show the element and a short surrounding string, and should not require the scholar to read the XPath.
- **Sidebar Save.** Phase 4 prefers one per-field writer used by both screens. If the sidebar dialog must keep a single Save for a while, say so in this doc when that choice is made.
- **Column set per kind** for phase 1. Resolved: person shows name, romanization, dates, and authority; place shows name and administrative level; work shows name, author, and dates; organization and office show name and romanization; thing shows name and sub-type. The column menu can turn the others on, and the choice is remembered per kind.

## 9. Relationship to existing docs

| Document                                                                 | Role                                                                                                                         |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| [entity-database-viewer-planning.md](entity-database-viewer-planning.md) | Shipped viewer (query, normalized fields, list, card, sidebar edit). Historical. This doc redesigns the window on top of it. |
| [entity-fast-entry-planning.md](entity-fast-entry-planning.md)           | Bulk grid. Phase 7 of this doc. Do not start it from here.                                                                   |
| [entity-data-provenance.md](entity-data-provenance.md)                   | `origin` / `source` / `status` on values. The right-hand column should show this; the reading card should not lead with it.  |
| [keyboard-shortcuts.md](keyboard-shortcuts.md)                           | Global bindings phase 4 must not steal.                                                                                      |
| **This doc**                                                             | Consultation layout, reading card, occurrences, shared edit path, curation previews.                                         |
