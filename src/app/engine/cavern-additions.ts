import {
  CAVERN_GENERATOR_VERSION,
  DENSITY_BUDGETS,
  HEIGHT,
  WIDTH,
  indexOf,
  isBlockingProp,
} from './model';
import type { CavernLayout, CavernSettings, Prop, PropKind } from './model';
import { gridDistances } from './grid-traversal';
import { MULTI_TILE_PROPS, POOL_FOOTPRINTS, propCells } from './prop-footprint';
import { hashSeed, Random, shuffleInPlace } from './random';

export const CAVERN_ADDITION_KINDS = [
  'crystal_grotto',
  'shallow_pool',
  'deep_pool',
] as const satisfies readonly PropKind[];
export type CavernAdditionKind = (typeof CAVERN_ADDITION_KINDS)[number];

function inEncounter(layout: CavernLayout, tile: number): boolean {
  const x = tile % WIDTH;
  const y = Math.floor(tile / WIDTH);
  const area = layout.encounter;
  return x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;
}

/** Pools may meet cave masonry, but wall contact is not required. */
export function placeCavernAdditions(
  layout: CavernLayout,
  seed: string,
  settings: Pick<CavernSettings, 'density' | 'crystalGrotto' | 'shallowPool' | 'deepPool'>,
  revision: number,
): readonly Prop[] | undefined {
  const requested: readonly CavernAdditionKind[] = [
    ...(settings.deepPool ? (['deep_pool'] as const) : []),
    ...(settings.crystalGrotto ? (['crystal_grotto'] as const) : []),
    ...(settings.shallowPool ? (['shallow_pool'] as const) : []),
  ];
  const placed: Prop[] = [];
  const occupied = new Set<number>();
  const blocked = new Set<number>();
  const route = new Set(layout.route);
  const open = layout.tiles.filter(Boolean).length;
  const budget = Math.floor(open * DENSITY_BUDGETS[settings.density]);
  for (const kind of requested) {
    const random = new Random(
      hashSeed([CAVERN_GENERATOR_VERSION, seed, 'addition', kind, revision].join(':')),
    );
    const sizes: { readonly width: number; readonly height: number }[] =
      kind === 'shallow_pool'
        ? [...POOL_FOOTPRINTS.shallow_pool.slice(1)]
        : kind === 'deep_pool'
          ? [...POOL_FOOTPRINTS.deep_pool.slice(1)]
          : [MULTI_TILE_PROPS[kind]];
    shuffleInPlace(sizes, random);
    let site:
      | { readonly x: number; readonly y: number; readonly shape: (typeof sizes)[number] }
      | undefined;
    for (const shape of sizes) {
      const candidates: { x: number; y: number }[] = [];
      for (let y = 0; y <= HEIGHT - shape.height; y++)
        for (let x = 0; x <= WIDTH - shape.width; x++) candidates.push({ x, y });
      shuffleInPlace(candidates, random);
      const point = candidates.find(({ x, y }) => {
        const prop: Prop = {
          kind,
          x,
          y,
          blocking: isBlockingProp(kind),
          variation: 0,
          footprint: shape,
          rotation: 0,
        };
        const cells = propCells(prop).map((cell) => indexOf(cell.x, cell.y));
        if (
          cells.some(
            (tile) =>
              !layout.tiles[tile] ||
              occupied.has(tile) ||
              inEncounter(layout, tile) ||
              (prop.blocking && route.has(tile)),
          )
        )
          return false;
        if (!prop.blocking) return true;
        const candidateBlocked = new Set([...blocked, ...cells]);
        if (
          candidateBlocked.size + (kind === 'deep_pool' && settings.crystalGrotto ? 4 : 0) >
          budget
        )
          return false;
        return (
          gridDistances(layout.tiles, layout.pathStart, candidateBlocked).size ===
          open - candidateBlocked.size
        );
      });
      if (point) {
        site = { ...point, shape };
        break;
      }
    }
    if (!site) return undefined;
    const prop: Prop = {
      kind,
      x: site.x,
      y: site.y,
      blocking: isBlockingProp(kind),
      variation: new Random(
        hashSeed([CAVERN_GENERATOR_VERSION, seed, 'addition-art', kind, revision].join(':')),
      ).next(),
      footprint: site.shape,
      rotation: 0,
    };
    const cells = propCells(prop).map((cell) => indexOf(cell.x, cell.y));
    placed.push(prop);
    for (const tile of cells) {
      occupied.add(tile);
      if (prop.blocking) blocked.add(tile);
    }
  }
  return placed;
}
