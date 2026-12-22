import { describe, expect, test } from 'vitest';
import { HEIGHT, WIDTH, indexOf } from './model';
import type { Cavern, CavernSettings } from './model';
import { changeCavernAppearance, generateCavern, shuffleCavernDetails } from './cavern-generate';
import { cavernLayoutError, validateCavern, validateCavernSettings } from './cavern-validation';
import { applyEditorCommand } from './object-editor/editor-commands';
import { applyCavernCommand } from './object-editor/cavern-commands';
import { makeSavedMap, parseSavedMap } from '../save/save-format';
import { gridDistances, NEIGHBORS_4 } from './grid-traversal';
import { propBounds, propCells } from './prop-footprint';
import { cavernGroups, cavernInstances } from './object-editor/cavern-document';
import { editorSelections } from './object-editor/editor-view';

function cavern(settings: CavernSettings): Cavern {
  const result = generateCavern(settings);
  if (!result.ok) throw new Error(`${settings.seed}: ${result.error}`);
  return result.map;
}

function touchesCaveWall(map: Cavern, cells: readonly { x: number; y: number }[]): boolean {
  return cells.some((cell) =>
    NEIGHBORS_4.some(([dx, dy]) => {
      const x = cell.x + dx;
      const y = cell.y + dy;
      return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && !map.layout.tiles[indexOf(x, y)];
    }),
  );
}

describe('cavern generation', () => {
  test.each(['crystal-grotto', 'shallow-pool', 'deep-pool'] as const)(
    '%s can rotate as a complete addition and retain its turn through a save',
    (id) => {
      const base = cavern({
        seed: 'cavern-pool-move',
        density: 'Balanced',
        character: 'Fungal',
        crystalGrotto: true,
        shallowPool: true,
        deepPool: true,
      });
      const group = cavernGroups(base).find((item) => item.id === id);
      if (!group) throw Error(`Missing ${id}`);
      expect(
        applyCavernCommand(base, {
          kind: 'move-group',
          id,
          target: { x: WIDTH - 1, y: HEIGHT - 1 },
          rotation: 1,
        }).ok,
      ).toBe(false);
      let rotated;
      for (let y = 0; y < HEIGHT && !rotated; y++)
        for (let x = 0; x < WIDTH; x++) {
          const result = applyCavernCommand(base, {
            kind: 'move-group',
            id,
            target: { x, y },
            rotation: 1,
          });
          if (result.ok) {
            rotated = result.document;
            break;
          }
        }
      expect(rotated).toBeDefined();
      if (!rotated) return;
      const original = cavernInstances(base).find((item) => group.members.includes(item.id))?.prop;
      const turned = cavernInstances(rotated).find((item) => group.members.includes(item.id))?.prop;
      if (!original || !turned) throw Error(`Missing ${id} prop`);
      expect(turned.rotation).toBe(1);
      expect(propBounds(turned)).toMatchObject({
        width: propBounds(original).height,
        height: propBounds(original).width,
      });
      const selection = editorSelections(rotated).find((item) => item.groupId === id);
      expect(selection).toMatchObject({ rotation: 1, rotatable: true });
      const saved = makeSavedMap(
        rotated,
        `Rotated ${id}`,
        'data:image/png;base64,AAAA',
        `rotated-${id}`,
        '2026-12-13T00:00:00.000Z',
      );
      expect(parseSavedMap(saved)?.map).toEqual(rotated);
      expect(applyCavernCommand(rotated, { kind: 'reset' })).toEqual({
        ok: true,
        document: base,
      });
    },
  );

  test('pools vary in size, may touch walls or lie inside chambers, and keep movement rules', () => {
    const densities = ['Sparse', 'Balanced', 'Cluttered'] as const;
    const sizes = { shallow_pool: new Set<string>(), deep_pool: new Set<string>() };
    const wallContacts = new Set<boolean>();
    for (let i = 0; i < 30; i++) {
      const settings: CavernSettings = {
        seed: `cavern-additions-${i}`,
        density: densities[i % densities.length]!,
        character: i % 2 ? 'Fungal' : 'Limestone',
        crystalGrotto: true,
        shallowPool: true,
        deepPool: true,
      };
      const map = cavern(settings);
      expect(cavern(settings)).toEqual(map);
      expect(validateCavern(map)).toBeUndefined();
      expect(cavernGroups(map)).toHaveLength(3);
      for (const [kind, blocking] of [
        ['crystal_grotto', true],
        ['shallow_pool', false],
        ['deep_pool', true],
      ] as const) {
        const feature = map.decoration.props.filter((prop) => prop.kind === kind);
        expect(feature).toHaveLength(1);
        const prop = feature[0]!;
        expect(prop.blocking).toBe(blocking);
        if (kind === 'shallow_pool' || kind === 'deep_pool') {
          sizes[kind].add(`${prop.footprint?.width}x${prop.footprint?.height}`);
          wallContacts.add(touchesCaveWall(map, propCells(prop)));
        }
      }
    }
    expect(sizes.shallow_pool.size).toBeGreaterThan(1);
    expect(sizes.deep_pool.size).toBeGreaterThan(1);
    expect(wallContacts).toEqual(new Set([true, false]));
  });

  test('a pool can move beside a wall or inside a chamber and survives a save', () => {
    const base = cavern({
      seed: 'cavern-pool-move',
      density: 'Balanced',
      character: 'Fungal',
      crystalGrotto: true,
      shallowPool: true,
      deepPool: true,
    });
    const pool = cavernGroups(base).find((group) => group.id === 'deep-pool');
    expect(pool).toBeDefined();
    if (!pool) return;
    for (const besideWall of [true, false]) {
      let moved;
      for (let y = 0; y <= HEIGHT - pool.area.height && !moved; y++)
        for (let x = 0; x <= WIDTH - pool.area.width; x++) {
          if (x === pool.area.x && y === pool.area.y) continue;
          const cells = Array.from({ length: pool.area.width * pool.area.height }, (_, i) => ({
            x: x + (i % pool.area.width),
            y: y + Math.floor(i / pool.area.width),
          }));
          if (touchesCaveWall(base, cells) !== besideWall) continue;
          const result = applyEditorCommand(base, {
            kind: 'move-group',
            id: pool.id,
            target: { x, y },
          });
          if (result.ok) {
            moved = result.document;
            break;
          }
        }
      expect(moved).toBeDefined();
      if (!moved) continue;
      const saved = makeSavedMap(
        moved,
        'Moved deep pool',
        'data:image/png;base64,AAAA',
        'moved-deep-pool',
        '2026-12-11T00:00:00.000Z',
      );
      expect(parseSavedMap(saved)?.map).toEqual(moved);
    }
    expect(base.decoration.deepPool).toBe(true);
    expect(base.objectEdits).toBeUndefined();
  });

  test('saved additions reject a missing feature or incorrect pool movement type', () => {
    const map = cavern({
      seed: 'cavern-addition-validation',
      density: 'Balanced',
      character: 'Limestone',
      shallowPool: true,
      deepPool: true,
    });
    const saved = makeSavedMap(
      map,
      'Pools',
      'data:image/png;base64,AAAA',
      'pool-validation',
      '2026-12-12T00:00:00.000Z',
    );
    const missing = {
      ...saved,
      map: {
        ...map,
        decoration: {
          ...map.decoration,
          props: map.decoration.props.filter((prop) => prop.kind !== 'deep_pool'),
        },
      },
    };
    expect(parseSavedMap(missing)).toBeUndefined();
    const wrongMovement = {
      ...saved,
      map: {
        ...map,
        decoration: {
          ...map.decoration,
          props: map.decoration.props.map((prop) =>
            prop.kind === 'shallow_pool' ? { ...prop, blocking: true } : prop,
          ),
        },
      },
    };
    expect(parseSavedMap(wrongMovement)).toBeUndefined();
    const wrongSize = {
      ...saved,
      map: {
        ...map,
        decoration: {
          ...map.decoration,
          props: map.decoration.props.map((prop) =>
            prop.kind === 'deep_pool' ? { ...prop, footprint: { width: 6, height: 2 } } : prop,
          ),
        },
      },
    };
    expect(parseSavedMap(wrongSize)).toBeUndefined();
  });

  test('adding and removing all features restores the original decoration', () => {
    const settings: CavernSettings = {
      seed: 'cavern-feature-toggle',
      density: 'Balanced',
      character: 'Fungal',
    };
    const base = cavern(settings);
    const selected = changeCavernAppearance(base, {
      ...settings,
      crystalGrotto: true,
      shallowPool: true,
      deepPool: true,
    });
    expect(selected.layout).toEqual(base.layout);
    expect(selected.surfaceSeed).toBe(base.surfaceSeed);
    expect(selected.decoration.crystalGrotto).toBe(true);
    expect(selected.decoration.shallowPool).toBe(true);
    expect(selected.decoration.deepPool).toBe(true);
    const shuffled = shuffleCavernDetails(selected);
    expect(shuffled.decoration.revision).toBe(1);
    expect(shuffled.decoration.shallowPool).toBe(true);
    const restored = changeCavernAppearance(selected, settings);
    expect(restored.decoration).toEqual(base.decoration);
    expect(restored.layout).toEqual(base.layout);
  });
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
