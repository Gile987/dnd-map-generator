import type { Cavern, Prop, QuarterTurn } from '../model';
import { arrangementInstances } from './arrangement';
import type { ArrangementEdits, AuthoredArrangement } from './arrangement';
import type { AddedObject } from './document';
import { orderedObjects } from './drawing-order';
import { isCavernSurface } from './cavern-catalog';
import { propBounds } from '../prop-footprint';
import { transformedGroup } from './group-rotation';
import type { ObjectGroup } from './object-group';

export const CAVERN_GROUP_IDS = ['crystal-grotto', 'shallow-pool', 'deep-pool'] as const;
export type CavernGroupId = (typeof CAVERN_GROUP_IDS)[number];
export type CavernEditsV1 = ArrangementEdits<CavernGroupId>;
export type AuthoredCavern = AuthoredArrangement<Cavern, CavernGroupId>;
export type CavernDocument = Cavern | AuthoredCavern;
export interface ResolvedCavern extends Omit<Cavern, 'objectEdits'> {
  readonly objectEdits: 'resolved';
  readonly instances: readonly AddedObject[];
  readonly order: readonly string[];
  readonly artTurns: ReadonlyMap<Prop, QuarterTurn>;
}
export type CavernDrawing = Cavern | ResolvedCavern;

export function cavernBase(map: CavernDocument): Cavern {
  if (!map.objectEdits) return map;
  const { objectEdits: _edits, ...base } = map;
  return base;
}

export function cavernInstances(map: CavernDocument): readonly AddedObject[] {
  return arrangementInstances(map.decoration.props, map.objectEdits, cavernGroups(cavernBase(map)));
}

export function cavernGroups(base: Cavern): readonly ObjectGroup<CavernGroupId>[] {
  const items = base.decoration.props.map((prop, i) => ({ id: `base-${i}`, prop }));
  return (
    [
      ['crystal-grotto', 'crystal_grotto', 'Crystal grotto'],
      ['shallow-pool', 'shallow_pool', 'Shallow pool'],
      ['deep-pool', 'deep_pool', 'Deep pool'],
    ] as const
  ).flatMap(([id, kind, label]) => {
    const item = items.find((entry) => entry.prop.kind === kind);
    return item ? [{ id, label, members: [item.id], area: propBounds(item.prop) }] : [];
  });
}

export function currentCavernGroups(map: CavernDocument): readonly ObjectGroup<CavernGroupId>[] {
  return cavernGroups(cavernBase(map)).map((group) =>
    transformedGroup(
      group,
      map.objectEdits?.groups.find((move) => move.id === group.id),
    ),
  );
}

export function orderedCavernObjects(
  map: CavernDocument,
  items: readonly AddedObject[] = cavernInstances(map),
): readonly AddedObject[] {
  const surfaces = items.filter((item) => isCavernSurface(item.prop.kind));
  const surfaceIds = new Set(surfaces.map((item) => item.id));
  return orderedObjects(
    [...surfaces, ...items.filter((item) => !surfaceIds.has(item.id))],
    map.objectEdits?.order ?? [],
  );
}

export function resolveCavern(map: CavernDocument): CavernDrawing {
  if (!map.objectEdits) return map;
  const items = cavernInstances(map);
  return {
    ...cavernBase(map),
    objectEdits: 'resolved',
    instances: items,
    order: orderedCavernObjects(map, items).map((item) => item.id),
    artTurns: new Map(),
    decoration: { ...map.decoration, props: items.map((item) => item.prop) },
  };
}
