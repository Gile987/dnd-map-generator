import { mkdirSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { expect, test } from 'vitest';
import { generateCourtyard } from '../src/app/engine/courtyard-generate';
import { ALL_COURTYARD_CHARACTERS } from '../src/app/engine/model';
import { courtyardGroups } from '../src/app/engine/object-editor/courtyard-document';
import { renderMap } from '../src/app/rendering/render-map';
import { drawProp } from '../src/app/rendering/props';

test('render both ruined market arrangements for visual review', () => {
  mkdirSync('artifacts/market', { recursive: true });
  const seen = new Set<number>();
  for (let seed = 0; seed < 30 && seen.size < 2; seed++) {
    const result = generateCourtyard({
      seed: `market-${seed}`,
      density: 'Balanced',
      character: 'Overgrown',
      fountain: false,
      market: true,
    });
    if (!result.ok) continue;
    const stall = result.map.decoration.props.find((p) => p.kind === 'market_stall');
    const group = courtyardGroups(result.map).find((item) => item.id === 'market');
    if (!stall || !group || seen.has(stall.variation)) continue;
    seen.add(stall.variation);
    const full = createCanvas(2560, 1920);
    renderMap(full.getContext('2d'), result.map, { grid: true, pixelsPerTile: 64 });
    writeFileSync(`artifacts/market/arrangement-${seen.size}-full.png`, full.toBuffer('image/png'));
    const detail = createCanvas(512, 448);
    detail
      .getContext('2d')
      .drawImage(full, (group.area.x - 1) * 64, (group.area.y - 1) * 64, 512, 448, 0, 0, 512, 448);
    writeFileSync(
      `artifacts/market/arrangement-${seen.size}-detail.png`,
      detail.toBuffer('image/png'),
    );
  }
  expect(seen).toEqual(new Set([0.25, 0.75]));
});

test('render the market against every Courtyard character for visual review', () => {
  mkdirSync('artifacts/market', { recursive: true });
  for (const character of ALL_COURTYARD_CHARACTERS) {
    const result = generateCourtyard({
      seed: 'market-court',
      density: 'Balanced',
      character,
      fountain: false,
      market: true,
    });
    if (!result.ok) throw Error(`${character}: ${result.error}`);
    const group = courtyardGroups(result.map).find((item) => item.id === 'market');
    if (!group) throw Error('Missing market group');
    const full = createCanvas(2560, 1920);
    renderMap(full.getContext('2d'), result.map, { grid: true, pixelsPerTile: 64 });
    const detail = createCanvas(512, 448);
    detail
      .getContext('2d')
      .drawImage(full, (group.area.x - 1) * 64, (group.area.y - 1) * 64, 512, 448, 0, 0, 512, 448);
    writeFileSync(
      `artifacts/market/${character.toLowerCase()}-detail.png`,
      detail.toBuffer('image/png'),
    );
  }
});

test('market sprites stay within occupied squares at every quarter turn', () => {
  for (const kind of ['market_stall', 'market_crate', 'market_barrel', 'market_goods'] as const)
    for (const rotation of kind === 'market_stall' ? ([0, 1, 2, 3] as const) : ([0] as const)) {
      const multi = kind === 'market_stall';
      const prop = {
        x: 1,
        y: 1,
        kind,
        blocking: kind !== 'market_goods',
        variation: 0.25,
        ...(multi ? { footprint: { width: 3, height: 2 }, rotation } : {}),
      };
      const canvas = createCanvas(320, 320),
        ctx = canvas.getContext('2d');
      ctx.setTransform(64, 0, 0, 64, 0, 0);
      drawProp(ctx, prop);
      const width = multi ? (rotation % 2 ? 2 : 3) : 1,
        height = multi ? (rotation % 2 ? 3 : 2) : 1;
      const pixels = ctx.getImageData(0, 0, 320, 320).data;
      let count = 0;
      for (let y = 0; y < 320; y++)
        for (let x = 0; x < 320; x++)
          if (pixels[(y * 320 + x) * 4 + 3]) {
            count++;
            expect(x >= 64 && x < (1 + width) * 64 && y >= 64 && y < (1 + height) * 64).toBe(true);
          }
      expect(count).toBeGreaterThan(200);
    }
});
