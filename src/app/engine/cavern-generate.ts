import {
  CAVERN_GENERATOR_VERSION,
  DENSITY_BUDGETS,
  HEIGHT,
  WIDTH,
  indexOf,
  isBlockingProp,
} from './model';
import type {
  Cavern,
  CavernCharacter,
  CavernGenerationResult,
  CavernLayout,
  CavernSettings,
  Density,
  Point,
  Prop,
} from './model';
import { hashSeed, Random, shuffleInPlace } from './random';
import { gridDistances } from './grid-traversal';
import { nextDetailRevision } from './decoration-revision';
import { validateCavern, validateCavernSettings } from './cavern-validation';
import { placeCavernAdditions } from './cavern-additions';
import { propCells } from './prop-footprint';

function caveSeed(seed: string, stream: string, ...parts: (string | number)[]): number {
  return hashSeed([CAVERN_GENERATOR_VERSION, seed, stream, ...parts].join(':'));
}

interface Chamber extends Point {
  readonly rx: number;
  readonly ry: number;
  readonly phase: number;
}

function carvePassage(tiles: boolean[], from: Point, to: Point, random: Random): number[] {
  const route: number[] = [];
  let x = from.x,
    y = from.y;
  while (true) {
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const px = x + dx,
          py = y + dy;
        if (px >= WIDTH || py >= HEIGHT) continue;
        const tile = indexOf(px, py);
        tiles[tile] = true;
        route.push(tile);
      }
    const horizontal = Math.abs(to.x - x),
      vertical = Math.abs(to.y - y);
    if (!horizontal && !vertical) break;
    if (horizontal && (!vertical || random.next() < horizontal / (horizontal + vertical)))
      x += Math.sign(to.x - x);
    else y += Math.sign(to.y - y);
  }
  return route;
}

function carveChamber(tiles: boolean[], chamber: Chamber): void {
  for (let y = 1; y < HEIGHT - 1; y++) {
    for (let x = 1; x < WIDTH - 1; x++) {
      const dx = (x - chamber.x) / chamber.rx;
      const dy = (y - chamber.y) / chamber.ry;
      const angle = Math.atan2(dy, dx);
      const edge =
        1 +
        0.09 * Math.sin(angle * 3 + chamber.phase) +
        0.045 * Math.sin(angle * 7 - chamber.phase);
      if (dx * dx + dy * dy <= edge) tiles[indexOf(x, y)] = true;
    }
  }
}

function createCavernLayout(seed: string, attempt: number): CavernLayout {
  const random = new Random(caveSeed(seed, 'layout', attempt));
  const chambers: readonly Chamber[] = [
    {
      x: random.int(9, 10),
      y: random.int(9, 12),
      rx: random.int(4, 5),
      ry: random.int(4, 5),
      phase: random.next() * 6,
    },
    {
      x: random.int(19, 21),
      y: random.int(18, 20),
      rx: random.int(5, 6),
      ry: random.int(4, 5),
      phase: random.next() * 6,
    },
    {
      x: random.int(30, 31),
      y: random.int(8, 11),
      rx: random.int(4, 5),
      ry: random.int(4, 5),
      phase: random.next() * 6,
    },
  ];
  const tiles = Array<boolean>(WIDTH * HEIGHT).fill(false);
  for (const chamber of chambers) carveChamber(tiles, chamber);
  const center = chambers[1]!;
  const encounter = { x: center.x - 2, y: center.y - 2, width: 5, height: 5 };
  for (let y = encounter.y; y < encounter.y + encounter.height; y++)
    for (let x = encounter.x; x < encounter.x + encounter.width; x++) tiles[indexOf(x, y)] = true;
  const pathStart = { x: 0, y: chambers[0]!.y + random.int(-1, 1) };
  const pathEnd = { x: WIDTH - 1, y: chambers[2]!.y + random.int(-1, 1) };
  const mainRoute = [
    ...carvePassage(tiles, pathStart, chambers[0]!, random),
    ...carvePassage(tiles, chambers[0]!, center, random),
    ...carvePassage(tiles, center, chambers[2]!, random),
    ...carvePassage(tiles, chambers[2]!, pathEnd, random),
  ];
  return {
    tiles,
    route: [...new Set(mainRoute)],
    pathStart,
    pathEnd,
    encounter,
  };
}

function decorateCavern(
  layout: CavernLayout,
  seed: string,
  character: CavernCharacter,
  density: Density,
  revision: number,
  additions: Pick<CavernSettings, 'crystalGrotto' | 'shallowPool' | 'deepPool'>,
): Cavern['decoration'] | undefined {
  const random = new Random(caveSeed(seed, 'decoration', character, density, revision));
  const route = new Set(layout.route);
  const open = layout.tiles.filter(Boolean).length;
  const candidates = layout.tiles.flatMap((floor, tile) => (floor ? [tile] : []));
  shuffleInPlace(candidates, random);
  const props: Prop[] = [];
  const blocked = new Set<number>();
  const occupied = new Set<number>();
  const target = Math.floor(open * DENSITY_BUDGETS[density] * 0.62);
  for (const tile of candidates) {
    if (blocked.size >= target) break;
    const x = tile % WIDTH;
    const y = Math.floor(tile / WIDTH);
    const area = layout.encounter;
    if (
      route.has(tile) ||
      (x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height)
    )
      continue;
    const kind = random.next() < 0.64 ? 'stalagmite' : random.next() < 0.7 ? 'boulder' : 'rubble';
    blocked.add(tile);
    if (gridDistances(layout.tiles, layout.pathStart, blocked).size !== open - blocked.size) {
      blocked.delete(tile);
      continue;
    }
    props.push({ kind, x, y, blocking: isBlockingProp(kind), variation: random.next() });
    occupied.add(tile);
  }
  const coverTarget = Math.floor(open * (character === 'Fungal' ? 0.075 : 0.035));
  let cover = 0;
  for (const tile of candidates) {
    if (cover >= coverTarget) break;
    if (occupied.has(tile)) continue;
    const x = tile % WIDTH;
    const y = Math.floor(tile / WIDTH);
    const kind = character === 'Fungal' && random.next() < 0.7 ? 'mushroom' : 'moss';
    props.push({ kind, x, y, blocking: false, variation: random.next() });
    occupied.add(tile);
    cover++;
  }
  if (!additions.crystalGrotto && !additions.shallowPool && !additions.deepPool)
    return { props, density, character, revision };
  const features = placeCavernAdditions(layout, seed, { ...additions, density }, revision);
  if (!features) return undefined;
  const reserved = new Set(
    features.flatMap((prop) => propCells(prop).map((p) => indexOf(p.x, p.y))),
  );
  const selectedBlocked = new Set(
    features
      .filter((prop) => prop.blocking)
      .flatMap((prop) => propCells(prop).map((p) => indexOf(p.x, p.y))),
  );
  const budget = Math.floor(open * DENSITY_BUDGETS[density]);
  if (selectedBlocked.size > budget) return undefined;
  const ordinary: Prop[] = [];
  for (const prop of props) {
    const cells = propCells(prop).map((p) => indexOf(p.x, p.y));
    if (cells.some((tile) => reserved.has(tile))) continue;
    if (prop.blocking) {
      const next = new Set([...selectedBlocked, ...cells]);
      if (
        next.size > budget ||
        gridDistances(layout.tiles, layout.pathStart, next).size !== open - next.size
      )
        continue;
      for (const tile of cells) selectedBlocked.add(tile);
    }
    ordinary.push(prop);
  }
  return {
    props: [...ordinary, ...features],
    density,
    character,
    revision,
    ...(additions.crystalGrotto ? { crystalGrotto: true as const } : {}),
    ...(additions.shallowPool ? { shallowPool: true as const } : {}),
    ...(additions.deepPool ? { deepPool: true as const } : {}),
  };
}

export function generateCavern(settings: CavernSettings): CavernGenerationResult {
  const settingsError = validateCavernSettings(settings);
  if (settingsError) return { ok: false, error: settingsError };
  const seed = settings.seed.trim();
  for (let attempt = 0; attempt < 16; attempt++) {
    const layout = createCavernLayout(seed, attempt);
    const decoration = decorateCavern(
      layout,
      seed,
      settings.character,
      settings.density,
      0,
      settings,
    );
    if (!decoration) continue;
    const map: Cavern = {
      type: 'cavern',
      version: CAVERN_GENERATOR_VERSION,
      seed,
      layout,
      surfaceSeed: caveSeed(seed, 'surface'),
      decoration,
    };
    if (!validateCavern(map)) return { ok: true, map };
  }
  return { ok: false, error: 'Could not generate a connected cavern. Try another seed.' };
}

export function shuffleCavernDetails(map: Cavern): Cavern {
  const decoration = decorateCavern(
    map.layout,
    map.seed,
    map.decoration.character,
    map.decoration.density,
    nextDetailRevision(map.decoration.revision),
    map.decoration,
  );
  if (!decoration) return map;
  const updated: Cavern = {
    ...map,
    decoration,
  };
  return validateCavern(updated) ? map : updated;
}

export function changeCavernAppearance(map: Cavern, settings: CavernSettings): Cavern {
  const decoration = decorateCavern(
    map.layout,
    map.seed,
    settings.character,
    settings.density,
    map.decoration.revision,
    settings,
  );
  if (!decoration) return map;
  const updated: Cavern = {
    ...map,
    decoration,
  };
  return validateCavern(updated) ? map : updated;
}
