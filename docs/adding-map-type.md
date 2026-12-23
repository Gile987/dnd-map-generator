# Adding a map type

The five current map types share a workbench, object editor, save library, preview,
and export path. They do not use a plug-in system: a new type needs a domain model
and explicit integration. This guide names the integration points so the work is
discoverable and reviewable. Do not make a new type the default branch of a
conditional; use an exhaustive switch and `assertNever` from `engine/model.ts`.

## Define the map

1. Add the map type to `ALL_MAP_TYPES` in `engine/model.ts`. Define its settings,
   generated model, generator version, and document type. Add it to `GeneratedMap`
   and `MapDocument`. Keep the map's unique layout and decoration rules in its
   engine module.
2. Implement deterministic generation, appearance changes, detail shuffle,
   settings validation, map validation, and dimensions. Use separate seeded
   streams for independent choices; check access, protected areas, and blocking
   budgets. A generated map should reproduce from its seed, accepted settings,
   revision, and generator version. Add its typed generation and fit-check
   definition to `workbench/map-generation.ts`; the session commits only a
   successful result.
3. Add a renderer and register its typed resolver/renderer pair in
   `rendering/map-renderers.ts`; `render-map.ts` dispatches through that table.
   Preview, thumbnails, and PNGs use this entry point. Check export bounds and
   filenames.

## Connect the workbench

4. Add a typed draft and conversion in `workbench/settings-draft.ts`; its mapped
   `DraftChange` and shared `updateDrafts` helper apply draft changes by type.
   Add the new map's typed pending-change definition in
   `workbench/map-settings.ts`.
   `WorkbenchSession` reads this shared result for Generate availability and
   layout-versus-appearance changes. Describe changed values in
   `pending-changes.ts`. Add settings controls in `settings-panel/`, and the
   labels, icon, map title, map stat label, object editor guidance, legend, and lifecycle status copy in
   `workbench/presentation.ts`. These tables use `Record<MapType, ...>` so the
   compiler requires an entry for every type. Audit any remaining UI branches
   in `app.html`, `map-panel/`, `object-editor/`, `preview/`, and export controls.
   Never let a generic `else` imply Forest, Tower, or another specific map.
5. Add the map's initial generator settings, draft restoration, and detail
   shuffle to the typed registry in `workbench/map-lifecycle.ts`. Extend its
   exhaustive helpers for initial maps, drafts, and shuffle. Extend
   `WorkbenchSession` for typed map storage and history initialization. The
   shared session owns draft updates, Undo/Redo, pins, and opening a save;
   generation choices and fit messages live in `map-generation.ts`, while map
   rules stay in the engine.
6. Add a map-specific catalog, validation rules, command adapter, and document
   resolver under `engine/object-editor/`. Register
   its typed operations in `map-editors.ts`; shared command and view dispatchers
   use that table. The shared paint command applies visited squares through each
   map's existing individual-object `add` command and commits one history entry.
   It uses existing `objectEdits.added` records, with no new save field; complete
   additions are not brushable. Reuse shared object metadata and arrangement helpers where
   their collision and layering semantics match. All current map types support
   editing; changing that contract needs an explicit capability design.

## Save and verify

7. Decide the save-format policy before adding stored fields. This private build
   currently accepts only format 41.0.0; it has no historical migrations.
   Update the explicit vocabulary in `save/save-format.ts`, shape and semantic
   parsing in `save/map-schema.ts`, and a frozen generated and edited example
   in `save/fixtures/<type>-current.json` when changing the stored contract.
   Include the fixture in `save/current-format.spec.ts`. Never infer supported
   saved kinds from the live engine catalog alone.
8. Add focused tests for deterministic generation, validation failures,
   edit/Undo behavior if supported, save and backup round trips, and rendering.
   Exercise preview and PNG export in a browser. Verify the new map can be
   selected, generated, saved, reopened, and exported without changing the
   existing maps. Add the type and its own expected legend and generated-layout
   status to `tests/map-type-copy.spec.ts`; that browser test must cover every
   entry in `ALL_MAP_TYPES`. `workbench/map-extension-contract.spec.ts` runs a shared
   lifecycle check for every entry in `ALL_MAP_TYPES`; it also checks that map,
   editable-map, draft, and parsed-draft type unions cover those entries. It
   must include the new type. Add a focused render comparison or reviewed pixel
   baseline for the new renderer. Review generated artwork visually.
9. Run `npm run typecheck:tests`, focused tests while implementing, then the
   full `npm test`, `npm run test:e2e`, and `npm run build` before calling a new
   map type complete. Use a Node version accepted by `package.json`. Report
   failed or unavailable checks explicitly. Update the README and this guide
   when integration points change.

## Extension target

Cavern is the fifth type and exercises this extension path. The typed registries
identified missing lifecycle, settings, generation, rendering, editing, storage,
and presentation entries during implementation. Cavern exposed two UI copy misses:
its export legend showed Tower instructions and a new Cavern layout reported a
Forest success message. Typed presentation tables and the browser copy test now
guard those paths, including map titles, stat labels, and object editor guidance.
New types receive shared history,
pins, preview, and export once their contracts are wired, but their generator,
validator, renderer, and object rules remain explicit domain work.

For Cavern, the private-development save-format decision was additive: format
41.0.0 gained a Cavern map type, two characters, a stalagmite prop kind, and
version 1 object edits. The optional Crystal grotto, Shallow pool, and Deep pool
were later added to the same private-development vocabulary with explicit
setting flags, prop kinds, and footprints. Pool footprints later gained several
explicitly accepted sizes; the original saved sizes retain their artwork. Existing four-type snapshots retain
their bodies and artwork. Rotation of complete Cavern additions is accepted in
the existing version 1 object-edit sidecar; it adds no stored field or base-prop
rotation. Older builds cannot understand Cavern maps or these additions in a
library or backup. Revisit the format policy before another stored-contract
change.
