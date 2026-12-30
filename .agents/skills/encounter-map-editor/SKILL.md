---
name: encounter-map-editor
description: Plan, implement, or review changes to Encounter Map Forge object editing that affect shared controls, commands, placement, or multiple map types. Use for brush tools, group transforms, editor history, and editor save behavior; skip isolated map artwork or ordinary copy edits.
---

# Encounter Map Forge object editor

Use this skill for changes to how users select, place, move, rotate, remove, or paint objects. Follow the local `AGENTS.md` when present and read the relevant sections of `README.md`. For a new map type or changed integration boundary, also follow [Adding a map type](../../../docs/adding-map-type.md). Shared architecture and behavior live in [README.md](../../../README.md); keep backlog and agent instructions local.

## Trace the complete edit

Before changing code, identify the affected map types and follow one action through:

1. The Angular controls and temporary placement state in `src/app/workbench/object-editor/` and the Canvas pointer handling in `src/app/preview/`.
2. The typed dispatch in `src/app/engine/object-editor/map-editors.ts`, shared command and selection helpers, and each affected map's adapter, catalog, and placement rules. Check that a control shown as available is accepted by its command handler and parser.
3. The accepted-map commit and Undo/Redo path in `src/app/workbench/workbench-session.ts`. A preview or rejected command must leave the accepted map and history intact. A successful user action must have the intended history boundary.
4. The resolved drawing path through `src/app/rendering/render-map.ts`, including preview, saved thumbnails, and PNG export. `rendering/map-renderers.ts` pairs each document resolver with its renderer. Keep canonical generated bases, authored documents, and transient resolved drawings distinct; never save a resolved drawing marker.
5. The stored edit sidecar and validation in `src/app/save/save-format.ts` and `src/app/save/map-schema.ts`. Decide explicitly whether the change uses the existing vocabulary or changes it. When it changes, update the current-format fixtures and parser coverage described in `docs/adding-map-type.md`.

## Shared interaction boundaries

- Read `ALL_MAP_TYPES` and `MAP_EDITORS`; do not assume the original four maps. Typed registration covers domain dispatch, not settings controls, visible copy or every browser gesture.
- For painting, follow the UI's temporary visited targets into `EditorCommand` and the shared `paint` reducer. It applies each distinct target through normal `add` validation against earlier successful placements, skips refusals and commits only the final document. An entirely refused/canceled stroke must preserve map and history. Test the stroke as one Undo/Redo step and retain authored-object limits; complete additions are not brush items.
- For room edits/rerolls, follow the separate `RoomPurposeRequest` path and source-identity check after asynchronous command loading. Preserve unrelated rooms, pending settings, global revision and doors. Keep replacement confirmation, protected rooms and boundary-crossing refusal intact; a new reroll must use reproducible state and normal placement checks.
- For Dungeon locks/selective Shuffle, trace `RoomLockRequest` and `RoomShuffleRequest` through the session and `room-locks.ts`/`room-shuffle.ts`. Use Current for eligibility and confirmation even while Pinned is displayed. Retain locked-room artwork/order, protected architecture/additions, doors and pending settings. Require confirmation before replacing eligible unlocked customizations, and commit only if every room succeeds. Recheck sources after asynchronous loading. Locks protect from Shuffle, not explicit object/room edits; Reset clears locks. Keep the optional version-5 lock field gated in the save vocabulary.
- Generation reservations and manual-placement restrictions can differ. For example, Cavern manual edits may use the generated route/encounter area if both entrances and every remaining floor square stay reachable. Validate the resolved arrangement with the domain adapter rather than treating generation reserves as permanent editing locks.

Keep map-specific ground, collision, reachability, floor, and blocking rules in their domain modules. Use shared code for the interaction and transaction semantics that genuinely apply to every affected map. A new map type still needs its own editor registration, catalog, and placement rules.

## Verify the behavior

- Exercise a valid edit and a rejected edit. Check the displayed selection and preview against the accepted result, then Undo/Redo, save/reopen, and PNG export where the change reaches those paths.
- For a feature presented on all map types, cover every map type in a shared contract or browser scenario and add focused domain cases where rules differ. Check the current `MapType` list rather than assuming a fixed count.
- Use `npm run typecheck:tests`, relevant unit tests, `npm run format:check`, and browser tests for interaction changes. Follow `AGENTS.md` for when the full suites and build are required. Inspect generated images when artwork or geometry changes. Compare large PNG buffers with a hash or `Buffer.equals`, avoiding deep assertion output on image bytes.
- Report exactly what ran, what passed or failed, and any map types or paths that remain unverified.
- The standard format script excludes this skill and `docs/`. When editing either document, check it explicitly with Prettier; documentation-only work needs documentation validation rather than application suites.
