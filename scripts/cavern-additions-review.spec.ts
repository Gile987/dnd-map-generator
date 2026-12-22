import { createCanvas } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { generateCavern } from '../src/app/engine/cavern-generate';
import { HEIGHT, WIDTH, indexOf } from '../src/app/engine/model';
import type { Cavern } from '../src/app/engine/model';
import { NEIGHBORS_4 } from '../src/app/engine/grid-traversal';
import { propCells } from '../src/app/engine/prop-footprint';
import { applyEditorCommand } from '../src/app/engine/object-editor/editor-commands';
import { cavernGroups } from '../src/app/engine/object-editor/cavern-document';
import { makeSavedMap } from '../src/app/save/save-format';
import { renderMap } from '../src/app/rendering/render-map';

function hasInteriorPool(map: Cavern): boolean {
  return map.decoration.props.some(
    (prop) =>
      (prop.kind === 'shallow_pool' || prop.kind === 'deep_pool') &&
      !propCells(prop).some((cell) =>
        NEIGHBORS_4.some(([dx, dy]) => {
          const x = cell.x + dx;
          const y = cell.y + dy;
          return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && !map.layout.tiles[indexOf(x, y)];
        }),
      ),
  );
}

test('renders varied pools and crystals and prepares frozen save examples', () => {
  mkdirSync('artifacts/cavern', { recursive: true });
  const records = [];
  for (const character of ['Limestone', 'Fungal'] as const) {
    const result = generateCavern({
      seed: `cavern-additions-${character.toLowerCase()}`,
      density: 'Balanced',
      character,
      crystalGrotto: true,
      shallowPool: true,
      deepPool: true,
    });
    if (!result.ok) throw Error(result.error);
    const canvas = createCanvas(2560, 1920);
    renderMap(canvas.getContext('2d'), result.map, { grid: true, pixelsPerTile: 64 });
    const first = canvas.toBuffer('image/png');
    renderMap(canvas.getContext('2d'), result.map, { grid: true, pixelsPerTile: 64 });
    expect(canvas.toBuffer('image/png')).toEqual(first);
    writeFileSync(`artifacts/cavern/additions-${character.toLowerCase()}.png`, first);
    if (character === 'Fungal') {
      records.push(
        makeSavedMap(
          result.map,
          'Varied Cavern pools',
          'data:image/png;base64,AAAA',
          'cavern-varied-pools-generated',
          '2026-12-12T00:00:00.000Z',
        ),
      );
      const pool = cavernGroups(result.map).find((group) => group.id === 'deep-pool');
      if (!pool) throw Error('Missing deep pool');
      let edited;
      for (let y = 0; y < 30 && !edited; y++)
        for (let x = 0; x < 40; x++) {
          if (x === pool.area.x && y === pool.area.y) continue;
          const move = applyEditorCommand(result.map, {
            kind: 'move-group',
            id: 'deep-pool',
            target: { x, y },
          });
          if (move.ok) {
            edited = move.document;
            break;
          }
        }
      if (!edited) throw Error('Could not move deep pool');
      records.push(
        makeSavedMap(
          edited,
          'Moved varied deep pool',
          'data:image/png;base64,AAAA',
          'cavern-varied-pools-edited',
          '2026-12-12T00:00:00.000Z',
        ),
      );
    }
  }
  let interior: Cavern | undefined;
  for (let i = 0; i < 40 && !interior; i++) {
    const result = generateCavern({
      seed: `cavern-interior-pool-${i}`,
      density: 'Balanced',
      character: 'Fungal',
      shallowPool: true,
      deepPool: true,
    });
    if (result.ok && hasInteriorPool(result.map)) interior = result.map;
  }
  expect(interior).toBeDefined();
  if (interior) {
    const canvas = createCanvas(2560, 1920);
    renderMap(canvas.getContext('2d'), interior, { grid: true, pixelsPerTile: 64 });
    writeFileSync('artifacts/cavern/additions-interior.png', canvas.toBuffer('image/png'));
  }
  writeFileSync(
    'artifacts/cavern/additions-current.json',
    JSON.stringify({ maps: records }, null, 2),
  );
});
