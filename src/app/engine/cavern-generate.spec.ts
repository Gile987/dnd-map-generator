import { describe, expect, test } from 'vitest';
import { HEIGHT, WIDTH, indexOf } from './model';
import type { Cavern, CavernSettings } from './model';
import { changeCavernAppearance, generateCavern, shuffleCavernDetails } from './cavern-generate';
import { cavernLayoutError, validateCavern, validateCavernSettings } from './cavern-validation';
import { applyEditorCommand } from './object-editor/editor-commands';
import { makeSavedMap, parseSavedMap } from '../save/save-format';
import { gridDistances, NEIGHBORS_4 } from './grid-traversal';

function cavern(settings: CavernSettings): Cavern {
  const result = generateCavern(settings);
  if (!result.ok) throw new Error(`${settings.seed}: ${result.error}`);
  return result.map;
}

describe('cavern generation', () => {
  test('is deterministic and produces reachable chambers across seeds, densities, and characters', () => {
    const densities = ['Sparse', 'Balanced', 'Cluttered'] as const;
    const characters = ['Limestone', 'Fungal'] as const;
    for (let i = 0; i < 36; i++) {
      const settings: CavernSettings = {
        seed: `cavern-batch-${i}`,
        density: densities[i % densities.length]!,
        character: characters[i % characters.length]!,
      };
      const map = cavern(settings);
      expect(cavern(settings)).toEqual(map);
      expect(validateCavern(map)).toBeUndefined();
      expect(map.layout.tiles).toHaveLength(WIDTH * HEIGHT);
      expect(map.layout.pathStart.x).toBe(0);
      expect(map.layout.pathEnd.x).toBe(WIDTH - 1);
      expect(map.layout.route).toContain(indexOf(map.layout.pathStart.x, map.layout.pathStart.y));
      expect(map.layout.route).toContain(indexOf(map.layout.pathEnd.x, map.layout.pathEnd.y));
    }
  });

  test('appearance and shuffle preserve layout and surface, while shuffle advances revision', () => {
    const settings: CavernSettings = {
      seed: 'echoing-depths',
      density: 'Balanced',
      character: 'Limestone',
    };
    const first = cavern(settings);
    const snapshot = structuredClone(first);
    const fungal = changeCavernAppearance(first, {
      ...settings,
      density: 'Cluttered',
      character: 'Fungal',
    });
    expect(fungal.layout).toEqual(first.layout);
    expect(fungal.surfaceSeed).toBe(first.surfaceSeed);
    expect(fungal.decoration.revision).toBe(0);
    expect(fungal.decoration.character).toBe('Fungal');
    const shuffled = shuffleCavernDetails(fungal);
    expect(shuffled.layout).toEqual(first.layout);
    expect(shuffled.surfaceSeed).toBe(first.surfaceSeed);
    expect(shuffled.decoration.revision).toBe(1);
    expect(shuffled).toEqual(shuffleCavernDetails(fungal));
    expect(first).toEqual(snapshot);
  });

  test('rejects disconnected floor, blocked route, and invalid settings', () => {
    const map = cavern({ seed: 'validation-cave', density: 'Balanced', character: 'Limestone' });
    expect(
      validateCavernSettings({ seed: '', density: 'Balanced', character: 'Limestone' }),
    ).toBeTruthy();
    const tiles = [...map.layout.tiles];
    tiles[indexOf(map.layout.pathStart.x, map.layout.pathStart.y)] = false;
    const noEntrance: Cavern = { ...map, layout: { ...map.layout, tiles } };
    expect(cavernLayoutError(noEntrance.layout)).toMatch(/entrance/i);
    const routeBlocked: Cavern = {
      ...map,
      decoration: {
        ...map.decoration,
        props: [
          ...map.decoration.props,
          {
            kind: 'stalagmite',
            x: map.layout.pathStart.x,
            y: map.layout.pathStart.y,
            blocking: true,
            variation: 0.5,
          },
        ],
      },
    };
    expect(validateCavern(routeBlocked)).toMatch(/route/i);
  });

  test('manual editing can use the encounter area and retain it through the save parser', () => {
    const map = cavern({ seed: 'editable-cave', density: 'Balanced', character: 'Limestone' });
    expect(
      applyEditorCommand(map, {
        kind: 'add',
        propKind: 'stalagmite',
        target: map.layout.pathStart,
      }).ok,
    ).toBe(false);
    const edited = applyEditorCommand(map, {
      kind: 'add',
      propKind: 'stalagmite',
      target: { x: map.layout.encounter.x + 2, y: map.layout.encounter.y + 2 },
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const saved = makeSavedMap(
      edited.document,
      'Edited cavern',
      'data:image/png;base64,AAAA',
      'edited-cavern',
      '2026-12-11T00:00:00.000Z',
    );
    expect(parseSavedMap(saved)?.map).toEqual(edited.document);
  });

  test('manual placement can use a generated route tile when the cave remains connected', () => {
    const base = cavern({ seed: 'editable-cave', density: 'Balanced', character: 'Limestone' });
    const prepared: Cavern = {
      ...base,
      decoration: { ...base.decoration, props: [] },
    };
    const open = prepared.layout.tiles.filter(Boolean).length;
    const { encounter, pathStart, pathEnd } = prepared.layout;
    const routeTile = prepared.layout.route.find((tile) => {
      const x = tile % WIDTH;
      const y = Math.floor(tile / WIDTH);
      if (
        (x === pathStart.x && y === pathStart.y) ||
        (x === pathEnd.x && y === pathEnd.y) ||
        (x >= encounter.x &&
          x < encounter.x + encounter.width &&
          y >= encounter.y &&
          y < encounter.y + encounter.height)
      )
        return false;
      return gridDistances(prepared.layout.tiles, pathStart, new Set([tile])).size === open - 1;
    });
    expect(routeTile).toBeDefined();
    if (routeTile === undefined) return;
    const target = { x: routeTile % WIDTH, y: Math.floor(routeTile / WIDTH) };
    const edited = applyEditorCommand(prepared, {
      kind: 'add',
      propKind: 'boulder',
      target,
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const saved = makeSavedMap(
      edited.document,
      'Open passage cavern',
      'data:image/png;base64,AAAA',
      'open-passage-cavern',
      '2026-12-11T00:00:00.000Z',
    );
    expect(parseSavedMap(saved)?.map).toEqual(edited.document);
    expect(gridDistances(prepared.layout.tiles, pathStart, new Set([routeTile])).size).toBe(
      open - 1,
    );
  });

  test('manual placement still refuses a real passage cut', () => {
    const base = cavern({ seed: 'editable-cave', density: 'Balanced', character: 'Limestone' });
    const prepared: Cavern = {
      ...base,
      decoration: { ...base.decoration, props: [] },
    };
    const { tiles, route, pathStart, pathEnd } = prepared.layout;
    const open = tiles.filter(Boolean).length;
    const start = indexOf(pathStart.x, pathStart.y);
    const end = indexOf(pathEnd.x, pathEnd.y);
    const cut = route
      .flatMap((first) => {
        const x = first % WIDTH;
        const y = Math.floor(first / WIDTH);
        return NEIGHBORS_4.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
          .filter(({ x, y }) => x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT)
          .map(({ x, y }) => [first, indexOf(x, y)] as const);
      })
      .find(
        ([first, second]) =>
          first !== start &&
          second !== start &&
          first !== end &&
          second !== end &&
          tiles[second] &&
          gridDistances(tiles, pathStart, new Set([first])).size === open - 1 &&
          gridDistances(tiles, pathStart, new Set([first, second])).size < open - 2,
      );
    expect(cut).toBeDefined();
    if (!cut) return;
    const [first, second] = cut;
    const placed = applyEditorCommand(prepared, {
      kind: 'add',
      propKind: 'boulder',
      target: { x: first % WIDTH, y: Math.floor(first / WIDTH) },
    });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(
      applyEditorCommand(placed.document, {
        kind: 'add',
        propKind: 'boulder',
        target: { x: second % WIDTH, y: Math.floor(second / WIDTH) },
      }),
    ).toMatchObject({
      ok: false,
      error: 'Keep both entrances connected and every cave chamber reachable.',
    });
  });
});
