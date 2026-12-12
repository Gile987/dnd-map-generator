import { DENSITY_BUDGETS, indexOf, isTilePosition } from '../model';
import type { Prop } from '../model';
import { gridDistances } from '../grid-traversal';
import { areasOverlap } from '../feature-reservation';
import { propBounds, propCells } from '../prop-footprint';
import { cavernInstances } from './cavern-document';
import type { CavernDocument } from './cavern-document';
import { cavernCapability, isCavernSurface } from './cavern-catalog';
import type { ObjectSelection } from './object-selection';

export function cavernObjectLock(
  _map: CavernDocument,
  _id: string,
  prop: Prop,
): string | undefined {
  const capability = cavernCapability(prop.kind);
  return capability?.editable ? undefined : (capability?.reason ?? 'This object is protected.');
}

export function cavernSelections(map: CavernDocument): readonly ObjectSelection[] {
  return cavernInstances(map).map((item) => {
    const lock = cavernObjectLock(map, item.id, item.prop);
    return {
      id: item.id,
      label: cavernCapability(item.prop.kind)?.label ?? item.prop.kind,
      position: item.prop,
      area: propBounds(item.prop),
      members: [item.id],
      props: [item.prop],
      removable: !lock,
      lock,
    };
  });
}

function collide(a: Prop, b: Prop): boolean {
  if (!areasOverlap(propBounds(a), propBounds(b))) return false;
  const surfaceA = isCavernSurface(a.kind),
    surfaceB = isCavernSurface(b.kind);
  return (!surfaceA && !surfaceB) || (surfaceA && surfaceB && a.kind === b.kind);
}

export function cavernPlacementError(map: CavernDocument): string | undefined {
  const items = cavernInstances(map);
  for (const item of items) {
    if (
      propCells(item.prop).some(
        (cell) => !isTilePosition(cell.x, cell.y) || !map.layout.tiles[indexOf(cell.x, cell.y)],
      )
    )
      return 'Place cavern objects on walkable cave floor.';
    const obstruction = items.find(
      (other) => other.id !== item.id && collide(item.prop, other.prop),
    );
    if (obstruction)
      return `${cavernCapability(item.prop.kind)?.label ?? item.prop.kind} overlaps another object at column ${Math.max(item.prop.x, obstruction.prop.x) + 1}, row ${Math.max(item.prop.y, obstruction.prop.y) + 1}.`;
  }
  const blocked = new Set(
    items
      .filter((item) => item.prop.blocking)
      .flatMap((item) => propCells(item.prop))
      .map((cell) => indexOf(cell.x, cell.y)),
  );
  const start = indexOf(map.layout.pathStart.x, map.layout.pathStart.y);
  const end = indexOf(map.layout.pathEnd.x, map.layout.pathEnd.y);
  if (blocked.has(start) || blocked.has(end)) return 'Keep both cavern entrances open.';
  if (map.layout.route.some((tile) => blocked.has(tile)))
    return 'Keep the cavern passage route clear.';
  const area = map.layout.encounter;
  for (let y = area.y; y < area.y + area.height; y++)
    for (let x = area.x; x < area.x + area.width; x++)
      if (blocked.has(indexOf(x, y))) return 'Keep the central encounter area clear.';
  const open = map.layout.tiles.filter(Boolean).length;
  if (blocked.size > Math.floor(open * DENSITY_BUDGETS[map.decoration.density]))
    return 'The cavern has reached its blocking limit.';
  const reached = gridDistances(map.layout.tiles, map.layout.pathStart, blocked);
  if (!reached.has(end) || reached.size !== open - blocked.size)
    return 'Keep both entrances connected and every cave chamber reachable.';
  return undefined;
}
