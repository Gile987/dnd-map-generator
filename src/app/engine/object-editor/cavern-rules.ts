import { DENSITY_BUDGETS, indexOf, isTilePosition } from '../model';
import type { Prop } from '../model';
import { gridDistances } from '../grid-traversal';
import { areasOverlap } from '../feature-reservation';
import { propBounds, propCells } from '../prop-footprint';
import { cavernInstances, currentCavernGroups } from './cavern-document';
import type { CavernDocument } from './cavern-document';
import { cavernCapability, isCavernSurface } from './cavern-catalog';
import type { ObjectSelection } from './object-selection';

export function cavernObjectLock(map: CavernDocument, id: string, prop: Prop): string | undefined {
  if (currentCavernGroups(map).some((group) => group.members.includes(id)))
    return 'Select the complete addition.';
  const capability = cavernCapability(prop.kind);
  return capability?.editable ? undefined : (capability?.reason ?? 'This object is protected.');
}

export function cavernSelections(map: CavernDocument): readonly ObjectSelection[] {
  const items = cavernInstances(map);
  const groups = currentCavernGroups(map);
  return [
    ...groups.map((group) => ({
      id: `group-${group.id}`,
      groupId: group.id,
      label: group.label,
      rotation: map.objectEdits?.groups.find((move) => move.id === group.id)?.rotation ?? 0,
      position: group.area,
      area: group.area,
      members: group.members,
      props: items.filter((item) => group.members.includes(item.id)).map((item) => item.prop),
      removable: false,
    })),
    ...items
      .filter((item) => !groups.some((group) => group.members.includes(item.id)))
      .map((item) => {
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
      }),
  ];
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
  const open = map.layout.tiles.filter(Boolean).length;
  if (blocked.size > Math.floor(open * DENSITY_BUDGETS[map.decoration.density]))
    return 'The cavern has reached its blocking limit.';
  const reached = gridDistances(map.layout.tiles, map.layout.pathStart, blocked);
  if (!reached.has(end) || reached.size !== open - blocked.size)
    return 'Keep both entrances connected and every cave chamber reachable.';
  return undefined;
}
