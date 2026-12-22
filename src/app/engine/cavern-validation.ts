import {
  ALL_CAVERN_CHARACTERS,
  ALL_DENSITIES,
  CAVERN_GENERATOR_VERSION,
  DENSITY_BUDGETS,
  HEIGHT,
  WIDTH,
  indexOf,
  isBlockingProp,
  isCavernPropKind,
  isTilePosition,
} from './model';
import type { Cavern, CavernLayout, CavernSettings } from './model';
import { gridDistances } from './grid-traversal';
import { propCells, propFootprintError } from './prop-footprint';
import { isDetailRevision } from './decoration-revision';

export function validateCavernSettings(settings: CavernSettings): string | undefined {
  if (!settings.seed.trim() || settings.seed.trim().length > 64)
    return 'Enter a seed between 1 and 64 characters.';
  if (!ALL_DENSITIES.includes(settings.density)) return 'Choose a valid decoration density.';
  if (!ALL_CAVERN_CHARACTERS.includes(settings.character))
    return 'Choose a valid cavern character.';
  if (
    [settings.crystalGrotto, settings.shallowPool, settings.deepPool].some(
      (selected) => selected !== undefined && typeof selected !== 'boolean',
    )
  )
    return 'Choose valid cavern additions.';
  return undefined;
}

export function cavernLayoutError(layout: CavernLayout): string | undefined {
  if (
    layout.tiles.length !== WIDTH * HEIGHT ||
    layout.tiles.some((tile) => typeof tile !== 'boolean')
  )
    return 'The cavern tile field has incorrect dimensions.';
  const open = layout.tiles.filter(Boolean).length;
  if (open < 200) return 'The cavern needs at least 200 walkable tiles.';
  if (
    !isTilePosition(layout.pathStart.x, layout.pathStart.y) ||
    !isTilePosition(layout.pathEnd.x, layout.pathEnd.y) ||
    layout.pathStart.x !== 0 ||
    layout.pathEnd.x !== WIDTH - 1 ||
    !layout.tiles[indexOf(layout.pathStart.x, layout.pathStart.y)] ||
    !layout.tiles[indexOf(layout.pathEnd.x, layout.pathEnd.y)]
  )
    return 'The cavern needs open entrances on its west and east edges.';
  const area = layout.encounter;
  if (
    !Number.isInteger(area.x) ||
    !Number.isInteger(area.y) ||
    area.width !== 5 ||
    area.height !== 5 ||
    area.x < 0 ||
    area.y < 0 ||
    area.x + area.width > WIDTH ||
    area.y + area.height > HEIGHT
  )
    return 'The cavern needs a five-by-five encounter area.';
  for (let y = area.y; y < area.y + area.height; y++)
    for (let x = area.x; x < area.x + area.width; x++)
      if (!layout.tiles[indexOf(x, y)]) return 'The encounter area must be walkable.';
  if (
    !layout.route.length ||
    layout.route.length > WIDTH * HEIGHT ||
    new Set(layout.route).size !== layout.route.length ||
    layout.route.some(
      (tile) =>
        !Number.isInteger(tile) || tile < 0 || tile >= WIDTH * HEIGHT || !layout.tiles[tile],
    )
  )
    return 'The cavern route is invalid.';
  const route = new Set(layout.route);
  if (
    !route.has(indexOf(layout.pathStart.x, layout.pathStart.y)) ||
    !route.has(indexOf(layout.pathEnd.x, layout.pathEnd.y))
  )
    return 'The cavern route must include both entrances.';
  const reached = gridDistances(layout.tiles, layout.pathStart);
  if (reached.size !== open) return 'The cavern floor must stay connected.';
  const outsideRoute = new Set<number>();
  for (let tile = 0; tile < layout.tiles.length; tile++)
    if (layout.tiles[tile] && !route.has(tile)) outsideRoute.add(tile);
  if (gridDistances(layout.tiles, layout.pathStart, outsideRoute).size !== route.size)
    return 'The cavern route must stay connected.';
  return undefined;
}

export function validateCavern(map: Cavern): string | undefined {
  if (map.version !== CAVERN_GENERATOR_VERSION) return 'Unsupported cavern generator version.';
  const settingsError = validateCavernSettings({ ...map.decoration, seed: map.seed });
  if (settingsError) return settingsError;
  if (!isDetailRevision(map.decoration.revision)) return 'Invalid cavern detail revision.';
  if (!Number.isSafeInteger(map.surfaceSeed) || map.surfaceSeed < 0)
    return 'Invalid cavern surface seed.';
  const layoutError = cavernLayoutError(map.layout);
  if (layoutError) return layoutError;
  for (const selected of [
    map.decoration.crystalGrotto,
    map.decoration.shallowPool,
    map.decoration.deepPool,
  ])
    if (selected !== undefined && selected !== true) return 'Invalid cavern addition setting.';
  const occupied = new Set<number>();
  const blocked = new Set<number>();
  const route = new Set(map.layout.route);
  for (const prop of map.decoration.props) {
    const footprintError = propFootprintError(prop);
    if (footprintError) return footprintError;
    if (!isCavernPropKind(prop.kind)) return 'A prop is not supported by cavern maps.';
    if (prop.blocking !== isBlockingProp(prop.kind)) return 'A prop has an invalid movement type.';
    if (!Number.isFinite(prop.variation) || prop.variation < 0 || prop.variation > 1)
      return 'A cavern prop has an invalid variation.';
    for (const cell of propCells(prop)) {
      if (!isTilePosition(cell.x, cell.y)) return 'A cavern prop leaves the map.';
      const tile = indexOf(cell.x, cell.y);
      if (!map.layout.tiles[tile]) return 'A cavern prop is outside walkable ground.';
      if (occupied.has(tile)) return 'Cavern props overlap.';
      occupied.add(tile);
      if (prop.blocking) {
        if (route.has(tile)) return 'A cavern prop blocks the entrance route.';
        const area = map.layout.encounter;
        if (
          cell.x >= area.x &&
          cell.x < area.x + area.width &&
          cell.y >= area.y &&
          cell.y < area.y + area.height
        )
          return 'A cavern prop blocks the encounter area.';
        blocked.add(tile);
      }
    }
  }
  for (const [selected, kind] of [
    [map.decoration.crystalGrotto, 'crystal_grotto'],
    [map.decoration.shallowPool, 'shallow_pool'],
    [map.decoration.deepPool, 'deep_pool'],
  ] as const)
    if (map.decoration.props.filter((prop) => prop.kind === kind).length !== (selected ? 1 : 0))
      return 'A cavern addition is missing or duplicated.';
  const open = map.layout.tiles.filter(Boolean).length;
  if (blocked.size > Math.floor(open * DENSITY_BUDGETS[map.decoration.density]))
    return 'Cavern decoration exceeds its blocking budget.';
  const reached = gridDistances(map.layout.tiles, map.layout.pathStart, blocked);
  if (reached.size !== open - blocked.size) return 'Cavern decoration disconnects walkable ground.';
  return undefined;
}
