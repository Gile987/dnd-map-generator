import type { Point, Prop, PropKind, QuarterTurn } from './model';
import type { ReservedArea } from './feature-reservation';

// Local, unrotated dimensions. Stored dimensions must match this definition.
export const MULTI_TILE_PROPS = {
  wooden_bench: { width: 2, height: 1 },
  wooden_bed: { width: 2, height: 1 },
  fallen_trunk: { width: 4, height: 1 },
  collapsed_wagon: { width: 3, height: 2 },
  dining_table: { width: 2, height: 1 },
  dry_fountain: { width: 3, height: 3 },
  stone_well: { width: 2, height: 2 },
  market_stall: { width: 3, height: 2 },
  crystal_grotto: { width: 2, height: 2 },
  shallow_pool: { width: 4, height: 2 },
  deep_pool: { width: 3, height: 2 },
} as const;

// The first size is the original saved footprint; new Cavern pools use the others.
export const POOL_FOOTPRINTS = {
  shallow_pool: [
    { width: 4, height: 2 },
    { width: 3, height: 2 },
    { width: 5, height: 2 },
    { width: 4, height: 3 },
  ],
  deep_pool: [
    { width: 3, height: 2 },
    { width: 2, height: 2 },
    { width: 4, height: 2 },
    { width: 3, height: 3 },
  ],
} as const;
export const QUARTER_TURNS: readonly QuarterTurn[] = [0, 1, 2, 3];

function isMultiTileKind(kind: PropKind): kind is keyof typeof MULTI_TILE_PROPS {
  return Object.hasOwn(MULTI_TILE_PROPS, kind);
}

export function propFootprintError(prop: Prop): string | undefined {
  if (!isMultiTileKind(prop.kind))
    return prop.footprint !== undefined || prop.rotation !== undefined
      ? 'This prop does not support an explicit footprint or rotation.'
      : undefined;
  const expected = MULTI_TILE_PROPS[prop.kind];
  const allowed =
    prop.kind === 'shallow_pool'
      ? POOL_FOOTPRINTS.shallow_pool
      : prop.kind === 'deep_pool'
        ? POOL_FOOTPRINTS.deep_pool
        : [expected];
  if (
    !allowed.some(
      (size) => prop.footprint?.width === size.width && prop.footprint?.height === size.height,
    ) ||
    prop.rotation === undefined ||
    !QUARTER_TURNS.includes(prop.rotation)
  )
    return 'A multi-tile prop needs its defined footprint and a quarter-turn rotation.';
  return undefined;
}

// x/y always anchor the top-left occupied tile, including after rotation.
export function propBounds(prop: Prop): ReservedArea {
  const footprint = prop.footprint ?? { width: 1, height: 1 };
  const sideways = (prop.rotation ?? 0) % 2 === 1;
  return {
    x: prop.x,
    y: prop.y,
    width: sideways ? footprint.height : footprint.width,
    height: sideways ? footprint.width : footprint.height,
  };
}

export function propCells(prop: Prop): readonly Point[] {
  const bounds = propBounds(prop);
  const cells: Point[] = [];
  for (let y = bounds.y; y < bounds.y + bounds.height; y++)
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) cells.push({ x, y });
  return cells;
}
