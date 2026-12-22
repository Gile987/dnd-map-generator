import { createHash } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import { expect, test } from 'vitest';
import cavern from '../save/fixtures/cavern-current.json';
import cavernAdditions from '../save/fixtures/cavern-additions-current.json';
import cavernVariedPools from '../save/fixtures/cavern-varied-pools-current.json';
import { parseSavedMap } from '../save/save-format';
import { resolveCavern } from '../engine/object-editor/cavern-document';
import { renderCavern } from './cavern-renderer';
import { renderMap } from './render-map';
import { drawCavernPool } from './cavern-props';

const reviewedWindowsPixels = {
  Limestone: 'ed3796472b3a1c48d3ce87e4a06e13ea5e6008074eff9c46d72d32757029e7ee',
  Fungal: '15e4fab96d1f27772bdfbae8672e89496be9a543ef56cc35ca6ad04eb4137bd5',
} as const;

for (const record of [...cavern.maps, ...cavernAdditions.maps, ...cavernVariedPools.maps]) {
  test(`${record.name} renders its frozen artwork through the shared map path`, () => {
    const parsed = parseSavedMap(record);
    if (!parsed || parsed.map.type !== 'cavern') throw Error('Missing current Cavern fixture');
    const map = parsed.map;
    const original = structuredClone(map);
    for (const pixelsPerTile of [8, 64]) {
      const width = 40 * pixelsPerTile;
      const height = 30 * pixelsPerTile;
      const actual = createCanvas(width, height).getContext('2d');
      const expected = createCanvas(width, height).getContext('2d');
      const options = { grid: false, pixelsPerTile };
      renderMap(actual, map, options);
      renderCavern(expected, resolveCavern(map), options);
      const pixels = Buffer.from(actual.getImageData(0, 0, width, height).data);
      expect(pixels.equals(Buffer.from(expected.getImageData(0, 0, width, height).data))).toBe(
        true,
      );
      if (
        pixelsPerTile === 64 &&
        process.platform === 'win32' &&
        cavern.maps.some((original) => original.id === record.id)
      )
        expect(createHash('sha256').update(pixels).digest('hex')).toBe(
          reviewedWindowsPixels[map.decoration.character],
        );
    }
    expect(map).toEqual(original);
  });
}

test('the original saved pool artwork keeps its reviewed Windows PNG bytes', () => {
  const record = cavernAdditions.maps[0];
  if (!record) throw Error('Missing original Cavern additions');
  const parsed = parseSavedMap(record);
  if (!parsed || parsed.map.type !== 'cavern') throw Error('Invalid Cavern additions');
  const canvas = createCanvas(2560, 1920);
  renderMap(canvas.getContext('2d'), parsed.map, { grid: true, pixelsPerTile: 64 });
  if (process.platform === 'win32')
    expect(createHash('sha256').update(canvas.toBuffer('image/png')).digest('hex')).toBe(
      '73dde7fcfbc899910497e24fd9e8316bd0c167c0e14952302092e97554d53775',
    );
});

test.each([
  ['shallow_pool', 3, 2, false],
  ['shallow_pool', 5, 2, false],
  ['shallow_pool', 4, 3, false],
  ['deep_pool', 2, 2, true],
  ['deep_pool', 4, 2, true],
  ['deep_pool', 3, 3, true],
] as const)('%s %i × %i water covers every occupied tile center', (kind, width, height, deep) => {
  const canvas = createCanvas((width + 2) * 64, (height + 2) * 64);
  const ctx = canvas.getContext('2d');
  ctx.scale(64, 64);
  ctx.translate(1 + width / 2, 1 + height / 2);
  drawCavernPool(
    ctx,
    {
      kind,
      x: 1,
      y: 1,
      blocking: deep,
      variation: 0.37,
      footprint: { width, height },
      rotation: 0,
    },
    deep,
  );
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      expect(ctx.getImageData((x + 1.5) * 64, (y + 1.5) * 64, 1, 1).data[3]).toBeGreaterThan(0);
  expect(ctx.getImageData(32, 32, 1, 1).data[3]).toBe(0);
});
