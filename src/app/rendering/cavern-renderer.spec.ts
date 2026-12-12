import { createHash } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import { expect, test } from 'vitest';
import cavern from '../save/fixtures/cavern-current.json';
import { parseSavedMap } from '../save/save-format';
import { resolveCavern } from '../engine/object-editor/cavern-document';
import { renderCavern } from './cavern-renderer';
import { renderMap } from './render-map';

const reviewedWindowsPixels = {
  Limestone: 'ed3796472b3a1c48d3ce87e4a06e13ea5e6008074eff9c46d72d32757029e7ee',
  Fungal: '15e4fab96d1f27772bdfbae8672e89496be9a543ef56cc35ca6ad04eb4137bd5',
} as const;

for (const record of cavern.maps) {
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
      if (pixelsPerTile === 64 && process.platform === 'win32')
        expect(createHash('sha256').update(pixels).digest('hex')).toBe(
          reviewedWindowsPixels[map.decoration.character],
        );
    }
    expect(map).toEqual(original);
  });
}
