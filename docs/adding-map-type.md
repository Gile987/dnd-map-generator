# Adding a map type

The four current map types share a workbench, object editor, save library, preview,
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
   labels, icon, and heading in `workbench/presentation.ts`.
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
   use that table. Reuse shared object metadata and arrangement helpers where
   their collision and layering semantics match. All current map types support
   editing; changing that contract needs an explicit capability design.

## Save and verify

7. Decide the save-format policy before adding stored fields. This private build
   currently accepts only format 41.0.0; it has no historical migrations.
   Update the explicit vocabulary in `save/save-format.ts`, shape and semantic
   parsing in `save/map-schema.ts`, and current-format fixtures when changing
   the stored contract. Never infer supported saved kinds from the live engine
   catalog alone.
8. Add focused tests for deterministic generation, validation failures,
   edit/Undo behavior if supported, save and backup round trips, and rendering.
   Exercise preview and PNG export in a browser. Verify the new map can be
   selected, generated, saved, reopened, and exported without changing the
   other four maps. `workbench/map-extension-contract.spec.ts` runs a shared
   lifecycle check for every entry in `ALL_MAP_TYPES`; it also checks that map,
   editable-map, draft, and parsed-draft type unions cover those entries. It
   must include the new type. Review generated artwork visually.
9. Run `npm run typecheck:tests`, focused `npm test` files, `npm run build`, and
   the relevant Playwright tests. Use a Node version accepted by `package.json`.
   Update the README and this guide when integration points change.

## Extension target

Adding a fifth type currently requires edits in several explicit dispatches.
Typed definitions cover lifecycle, settings, generation, rendering, and editing.
The session still needs typed storage; renderer and editor views, save parsing,
and map-specific rules also need integration. A temporary fifth key in
`ALL_MAP_TYPES` was checked with `npm run typecheck:tests`: the compiler reported
missing registry entries, typed storage, and presentation labels. This is an
early missing-wiring check, not proof that a complete fifth map works. A real
fifth-type implementation and its lifecycle/browser tests are still needed to
verify the full extension path. Do not claim automatic feature inheritance
until those checks pass.
