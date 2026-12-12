import { describe, expect, test } from 'vitest';
import { HEIGHT, WIDTH, indexOf } from './model';
import type { Cavern, CavernSettings } from './model';
import { changeCavernAppearance, generateCavern, shuffleCavernDetails } from './cavern-generate';
import { cavernLayoutError, validateCavern, validateCavernSettings } from './cavern-validation';
import { applyEditorCommand } from './object-editor/editor-commands';
import { makeSavedMap, parseSavedMap } from '../save/save-format';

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

  test('accepts a legal stalagmite edit and retains it through the save parser', () => {
    const map = cavern({ seed: 'editable-cave', density: 'Balanced', character: 'Limestone' });
    expect(
      applyEditorCommand(map, {
        kind: 'add',
        propKind: 'stalagmite',
        target: map.layout.pathStart,
      }).ok,
    ).toBe(false);
    expect(
      applyEditorCommand(map, {
        kind: 'add',
        propKind: 'stalagmite',
        target: { x: map.layout.encounter.x, y: map.layout.encounter.y },
      }).ok,
    ).toBe(false);
    let edited;
    for (const [tile, walkable] of map.layout.tiles.entries()) {
      if (!walkable) continue;
      const result = applyEditorCommand(map, {
        kind: 'add',
        propKind: 'stalagmite',
        target: { x: tile % WIDTH, y: Math.floor(tile / WIDTH) },
      });
      if (result.ok) {
        edited = result.document;
        break;
      }
    }
    expect(edited).toBeDefined();
    if (!edited) return;
    const saved = makeSavedMap(
      edited,
      'Edited cavern',
      'data:image/png;base64,AAAA',
      'edited-cavern',
      '2026-12-11T00:00:00.000Z',
    );
    expect(parseSavedMap(saved)?.map).toEqual(edited);
  });
});
