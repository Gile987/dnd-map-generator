import type { Cavern, Prop, QuarterTurn } from '../model';
import { arrangementInstances } from './arrangement';
import type { ArrangementEdits, AuthoredArrangement } from './arrangement';
import type { AddedObject } from './document';
import { orderedObjects } from './drawing-order';
import { isCavernSurface } from './cavern-catalog';

export type CavernEditsV1 = ArrangementEdits<never>;
export type AuthoredCavern = AuthoredArrangement<Cavern, never>;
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
  return arrangementInstances(map.decoration.props, map.objectEdits, []);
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
