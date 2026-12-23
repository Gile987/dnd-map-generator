import { indexOf } from './model';
import type { CourtyardLayout, Prop } from './model';
import { Random, shuffleInPlace, streamSeed } from './random';
import { gridDistances } from './grid-traversal';
import { propCells } from './prop-footprint';

export interface CourtyardMarket {
  readonly props: readonly Prop[];
  readonly reserve: ReadonlySet<number>;
}

/** The market uses its own seed stream so older courtyard decoration stays fixed. */
export function placeRuinedMarket(
  layout: CourtyardLayout,
  seed: string,
  protectedCells: ReadonlySet<number>,
): CourtyardMarket | undefined {
  const width = 6,
    height = 5;
  const sites: { x: number; y: number }[] = [];
  for (let y = layout.bounds.y + 2; y <= layout.bounds.y + layout.bounds.height - height - 2; y++)
    for (let x = layout.bounds.x + 2; x <= layout.bounds.x + layout.bounds.width - width - 2; x++)
      sites.push({ x, y });
  const random = new Random(streamSeed(seed, 'courtyard-market', 1));
  const arrangement = random.int(0, 1);
  shuffleInPlace(sites, random);
  const open = layout.tiles.filter(Boolean).length;
  for (const site of sites) {
    const reserve = new Set<number>();
    for (let y = site.y; y < site.y + height; y++)
      for (let x = site.x; x < site.x + width; x++) reserve.add(indexOf(x, y));
    if ([...reserve].some((tile) => !layout.tiles[tile] || protectedCells.has(tile))) continue;
    const at = (x: number, y: number) => ({ x: site.x + x, y: site.y + y });
    const props: Prop[] =
      arrangement === 0
        ? [
            {
              ...at(1, 1),
              kind: 'market_stall',
              footprint: { width: 3, height: 2 },
              rotation: 0,
              blocking: true,
              variation: 0.25,
            },
            { ...at(5, 4), kind: 'market_crate', blocking: true, variation: 0.25 },
            { ...at(4, 1), kind: 'market_barrel', blocking: true, variation: 0.25 },
            { ...at(0, 0), kind: 'market_goods', blocking: false, variation: 0.25 },
          ]
        : [
            {
              ...at(2, 2),
              kind: 'market_stall',
              footprint: { width: 3, height: 2 },
              rotation: 0,
              blocking: true,
              variation: 0.75,
            },
            { ...at(5, 4), kind: 'market_crate', blocking: true, variation: 0.75 },
            { ...at(1, 1), kind: 'market_barrel', blocking: true, variation: 0.75 },
            { ...at(0, 0), kind: 'market_goods', blocking: false, variation: 0.75 },
          ];
    const blocked = new Set(
      props
        .filter((prop) => prop.blocking)
        .flatMap((prop) => propCells(prop).map((cell) => indexOf(cell.x, cell.y))),
    );
    if (gridDistances(layout.tiles, { x: 0, y: 0 }, blocked).size === open - blocked.size)
      return { props, reserve };
  }
  return undefined;
}
