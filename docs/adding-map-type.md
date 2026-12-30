# Adding a map type

Dungeon, Forest, Courtyard, Tower and Cavern share a workbench, object editor,
library, preview and export path. A new type needs explicit domain work and typed
registrations; there is no runtime plug-in loader. Read the README's
[architecture and action flow](../README.md#architecture-and-action-flow) first.
For editor work, also follow the [object editor skill](../.agents/skills/encounter-map-editor/SKILL.md).

## Integration ownership

Paths below are relative to `src/app/` unless shown otherwise. The registries use
mapped `satisfies` contracts, binding each map tag to its exact input/output types.
Shared dispatchers still narrow unions with explicit branches; use `assertNever`
for exhaustive switches rather than treating an unknown tag as another map.

| Contract                                   | Integration point                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Tags, generated models and dimensions      | `engine/model.ts`: `ALL_MAP_TYPES`, `GeneratedMap`, `MapSettings`, `mapDimensions`                                                       |
| Accepted and editable documents            | `engine/object-editor/document.ts`: `MapDocument`, `EditableMapDocument`; `workbench/map-settings.ts`: `MapCollection`                   |
| Drafts and parsed settings                 | `workbench/settings-draft.ts`: map-specific draft, `SettingsDrafts`, `SettingsDraft`, `ParsedDraft`, conversion helpers and `parseDraft` |
| Pending comparison                         | `workbench/map-settings.ts`: `MAP_SETTINGS`, `mapSettingsState`                                                                          |
| Generation and fit checks                  | `workbench/map-generation.ts`: `MAP_GENERATION`, `generateForDraft`                                                                      |
| Initial state, restored drafts and shuffle | `workbench/map-lifecycle.ts`: `MAP_LIFECYCLE`, `initialMaps`, `initialDrafts`, `draftsForMap`, `shuffleMap`                              |
| Session storage, pins and history          | `workbench/workbench-session.ts`: `initialState`, `mapsWith` and shared session commands                                                 |
| Editing and drawing resolution             | `engine/object-editor/map-editors.ts`: `MAP_EDITORS`; exhaustive helpers in `editor-view.ts` and `editor-commands.ts`                    |
| Shared rendering                           | `rendering/map-renderers.ts`: `MAP_RENDERERS`; `rendering/render-map.ts`: `renderMap`                                                    |
| UI vocabulary                              | `workbench/presentation.ts`: typed labels, icons, headings, stat labels, legends, editor guidance and lifecycle messages                 |
| Persistence                                | `save/save-format.ts`: explicit vocabulary; `save/map-schema.ts`: shape, vocabulary, semantic validation and sidecar parsing             |

## Define the domain and drawing

1. Define the type, settings, canonical model, generator version, document union
   membership and dimensions. Generated bases must exclude authored sidecars;
   resolved drawings are temporary renderer inputs, never saved models. Keep
   `engine/` pure TypeScript without Angular or browser APIs.
2. Implement deterministic generation, settings validation, completed-map
   validation, appearance changes and detail shuffle. Keep unique geometry,
   blocking, reachability, protected areas and fit constraints in domain modules.
   Seed, accepted settings, detail revision and generator version reproduce the
   generated result; use independent streams where choices should not perturb
   each other. Bound attempts and preserve caller-owned inputs.
3. Add a typed generator in `MAP_GENERATION`. Distinguish structural changes from
   appearance-only changes; strip sidecars before generation. Verify requested
   settings and additions actually applied: a generator returning the old map is
   a refused change, not successful acceptance of a mismatched draft. Session
   state must remain unchanged on failure.
4. Pair the document resolver with its renderer in `MAP_RENDERERS` and extend
   `renderMap`. Preview, thumbnail and PNG export must use this same drawing path.
   Audit `rendering/editor-prop.ts`, catalog artwork, character samples and addition
   illustrations when props or palettes differ. Check dimensions, export bounds,
   filenames and VTT guidance; Tower's variable sheet and floor cropping are
   explicit special cases, not assumptions for a new type.

## Connect settings, lifecycle and controls

5. Add the raw draft, accepted-to-draft conversion and parsed settings branch in
   `settings-draft.ts`. `DraftChange` is mapped from `SettingsDrafts`; shared
   `updateDrafts` applies the identified type without a second draft store. Add the
   comparator to `MAP_SETTINGS` and descriptions to `pending-changes.ts`. Seed
   normalization must not create false differences; invalid raw inputs must
   remain available for correction.
6. Add initial settings, draft restoration and shuffle to `MAP_LIFECYCLE`, then
   extend its exhaustive helpers. Initial maps are generated eagerly once per
   session. Extend `MapCollection`, session `mapsWith`, initial histories and
   comparisons. Keep successful acceptance, history, pins and stale-source guards
   in the session rather than duplicating these in the registry or component.
7. Add actual settings controls and addition/character choices. Cover type
   selectors, draft summaries, pending changes, labels, icons, map titles/stat
   labels, lifecycle messages, legends and editor guidance. Audit `app.html`,
   `settings-panel/`, `map-panel/`, `object-editor/`, `preview/`, character/addition
   pickers, export controls and library filters/summaries. Exhaustive tables catch
   missing entries; handwritten UI branches and accessible copy need review too.
8. Supply a map-specific catalog, document resolver, selections, command adapter,
   edit parser and placement rules under `engine/object-editor/`. Register typed
   operations in `MAP_EDITORS` and extend shared dispatchers. Reuse arrangement
   helpers only when semantics match. All current types are editable; changing
   that contract requires an explicit capability design.

The shared paint command runs visited targets through the registered individual
`add` command in sequence, skips refused squares and commits the final accepted
document as one history entry. It uses ordinary `objectEdits.added` records, not a
new brush sidecar. Registering the editor enables the domain path, but browser
stroke, cancellation, floor and pointer behavior still need verification. Complete
additions remain outside the brush catalog and cannot be inserted or removed by it.

## Persist and verify

9. Decide the stored-contract policy explicitly. The current private build accepts
   only format `42.0.0` and each map's current generator; it has no migrations.
   `save/save-format.ts` intentionally lists stored kinds, fields, footprint sizes
   and sidecar versions separately from live engine catalogs. Update that
   vocabulary **and** shape/semantic parsing in `save/map-schema.ts`, per-map edit
   parsers and fixture coverage. Validate canonical bases separately from resolved
   arrangements. Never save the `objectEdits: 'resolved'` drawing marker or infer
   persisted support solely from `ALL_PROP_KINDS` or the editor catalog.
10. Freeze generated and edited records under `save/fixtures/<type>-current.json`
    and register both in `save/current-format.spec.ts`. Test exact values and
    non-mutating rejection, including forged fields on the wrong map type,
    incomplete addition membership, malformed footprints/turns, stale IDs and
    invalid resolved geometry. Preserve readable records and recovery data when a
    browser library contains unsupported data; do not migrate or rewrite it.
11. Extend `workbench/map-extension-contract.spec.ts` and its union-agreement checks.
    They iterate `ALL_MAP_TYPES` through initial state, rendering, invalid editing,
    save round-trip, shuffle/history, opening and seed generation. Add independent
    expected UI copy to `tests/map-type-copy.spec.ts`, also for every type. Add
    focused deterministic generator, placement and rendering checks, then browser
    coverage for select/generate, pending versus accepted state, valid/rejected
    edits, Undo/Redo, pins, save/reopen, backup and PNG export. Check keyboard and
    narrow layouts where the new controls appear.
12. Before calling a **new map type** complete, run `npm run typecheck:tests`,
    `npm test -- --maxWorkers=1`, `npm run test:e2e`, `npm run build` and
    `npm run format:check`. Inspect artwork and keep model/pixel baselines
    independent of current production constants. Use hashes or `Buffer.equals`
    for large image comparisons rather than deeply comparing PNG buffers. Report
    failed/unavailable checks and platform gaps. This full integration gate does
    not require full suites for every later small change or documentation edit.
13. Update README behavior, object availability, supported versions and verification
    scope, then this guide and the editor skill if their integration paths changed.
    Keep planning in the existing ignored local plan. Standard formatting excludes
    this guide and the skill: explicitly run Prettier on both. Do not create a PR;
    provide branch, commit and PR-text suggestions for the user.

## Current extension example: Cavern

Cavern is the fifth explicit integration. Its domain is in `cavern-generate.ts`,
`cavern-additions.ts`, `cavern-validation.ts` and `object-editor/cavern-*`; drawing
is in `rendering/cavern-renderer.ts` and `cavern-props.ts`. It demonstrated why
registration alone is insufficient: the original integration showed Tower's
legend and Forest's generation message. Typed presentation tables and the rendered
copy test now guard those paths for every map.

The current private-development `42.0.0` vocabulary includes the earlier Cavern additions:
the map tag, Limestone/Fungal characters, native prop kinds and version-1 edits;
Crystal grotto and pools added optional flags, explicit footprints and accepted
sizes. Original-size pools still use their original artwork. Rotation lives in
complete-group transforms, with canonical prop rotation remaining 0. Current
snapshots of the other maps retain their models and artwork. Older builds cannot
read the new vocabulary; this is not historical-format support or a migration.
Revisit the version decision for every future stored-contract change.

Cavern generation protects its route and encounter reserve; manual placement
checks actual entrance/free-floor connectivity instead of reserving those same
squares forever. Its domain adapter and save parser both enforce that distinction.
Ruined market similarly extends the current Courtyard vocabulary with an optional
flag and four prop kinds: the canonical seeded arrangement is validated first,
then version-2 sidecar transforms, rather than treating a modified base as an edit.

Dungeon room locks introduced format `42.0.0`; earlier formats are unsupported.
The optional `lockedRooms` list belongs to version-5 Dungeon edits and is gated by
`SaveVocabulary.dungeonRoomLocks`. Lock-only sidecars must parse; empty, repeated,
unknown and protected room IDs must fail. Global lifecycle Shuffle still operates
on uncustomized documents. Dungeon selective room Shuffle is a separate command,
loaded by `WorkbenchSession.shuffleRooms`, with source revalidation after loading,
explicit replacement confirmation and one atomic history boundary for all rooms.
Other map types do not acquire room locks through shared registration.
