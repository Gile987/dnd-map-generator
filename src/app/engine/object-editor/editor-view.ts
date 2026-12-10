import { objectRotation } from './object-rotation';
import { towerFloorAt } from '../tower';
import { towerCapability, TOWER_PALETTE } from './tower-catalog';
import { towerInstances, resolveTower, orderedTowerObjects } from './tower-document';
import { towerSelections } from './tower-rules';
import { forestCapability, FOREST_PALETTE } from './forest-catalog';
import { forestInstances, resolveForest, orderedForestObjects } from './forest-document';
import { forestSelections } from './forest-rules';
import { courtyardCapability, COURTYARD_PALETTE } from './courtyard-catalog';
import {
  courtyardInstances,
  resolveCourtyard,
  orderedCourtyardObjects,
} from './courtyard-document';
import { courtyardSelections } from './courtyard-rules';
import { dungeonCapability, DUNGEON_PALETTE } from './catalog';
import { dungeonInstances, resolveDungeon } from './document';
import type { EditableMapDocument } from './document';
import { assertNever } from '../model';
import type { MapDocument, PropKind } from '../model';
import { dungeonSelections } from './dungeon-selection';
import type { ObjectSelection } from './object-selection';
import { orderedDungeonObjects } from './dungeon-drawing-order';
import { objectOverlaps, stepObjectOrder } from './drawing-order';

export interface EditorSelection extends ObjectSelection {
  readonly groupId?: string;
  readonly rotatable: boolean;
}
export function isEditableMap(map: MapDocument): map is EditableMapDocument {
  return (
    map.type === 'dungeon' ||
    map.type === 'courtyard' ||
    map.type === 'forest' ||
    map.type === 'tower'
  );
}
export function editorInstances(map: EditableMapDocument) {
  switch (map.type) {
    case 'dungeon':
      return dungeonInstances(map);
    case 'forest':
      return forestInstances(map);
    case 'tower':
      return towerInstances(map);
    case 'courtyard':
      return courtyardInstances(map);
    default:
      return assertNever(map);
  }
}
export function editorSelections(map: EditableMapDocument): readonly EditorSelection[] {
  const selections = (() => {
    switch (map.type) {
      case 'dungeon':
        return dungeonSelections(map);
      case 'forest':
        return forestSelections(map);
      case 'tower':
        return towerSelections(map);
      case 'courtyard':
        return courtyardSelections(map);
      default:
        return assertNever(map);
    }
  })();
  return selections.map((item) => ({
    ...item,
    rotatable:
      !item.lock &&
      !item.architecture &&
      (item.groupId ? item.groupId !== 'fountain' && item.groupId !== 'well' : true),
    rotation: item.rotation ?? (item.props[0] ? objectRotation(item.props[0]) : 0),
  }));
}
export function editorPalette(map: EditableMapDocument) {
  switch (map.type) {
    case 'dungeon':
      return DUNGEON_PALETTE;
    case 'forest':
      return FOREST_PALETTE;
    case 'tower':
      return TOWER_PALETTE;
    case 'courtyard':
      return COURTYARD_PALETTE;
    default:
      return assertNever(map);
  }
}
export function editorObjectLabel(map: EditableMapDocument, kind: PropKind): string {
  switch (map.type) {
    case 'dungeon':
      return dungeonCapability(kind)?.label ?? kind;
    case 'forest':
      return forestCapability(kind)?.label ?? kind;
    case 'tower':
      return towerCapability(kind)?.label ?? kind;
    case 'courtyard':
      return courtyardCapability(kind)?.label ?? kind;
    default:
      return assertNever(map);
  }
}
export function editorOrderedObjects(map: EditableMapDocument) {
  switch (map.type) {
    case 'dungeon':
      return orderedDungeonObjects(
        dungeonInstances(map),
        map.objectEdits?.version === 5 ? map.objectEdits.order : [],
      );
    case 'forest':
      return orderedForestObjects(map);
    case 'tower':
      return orderedTowerObjects(map);
    case 'courtyard':
      return orderedCourtyardObjects(map);
    default:
      return assertNever(map);
  }
}
export function editorOverlaps(map: EditableMapDocument, showSecrets = false) {
  return objectOverlaps(
    editorVisibleObjects(map, showSecrets),
    editorVisibleSelections(map, showSecrets),
  );
}
export function editorOrderStep(
  map: EditableMapDocument,
  id: string,
  direction: 'forward' | 'backward',
) {
  return stepObjectOrder(editorOrderedObjects(map), editorSelections(map), id, direction);
}
export function resolveEditorMap(map: EditableMapDocument) {
  switch (map.type) {
    case 'dungeon':
      return resolveDungeon(map);
    case 'forest':
      return resolveForest(map);
    case 'tower':
      return resolveTower(map);
    case 'courtyard':
      return resolveCourtyard(map);
    default:
      return assertNever(map);
  }
}

/** Visibility is applied to both artwork and every discovery path, including layers. */
export function editorVisibleObjects(map: EditableMapDocument, showSecrets = false) {
  return editorOrderedObjects(map).filter(
    (item) => map.type !== 'tower' || showSecrets || !towerFloorAt(map, item.prop)?.secret,
  );
}
export function editorVisibleSelections(map: EditableMapDocument, showSecrets = false) {
  return editorSelections(map).filter(
    (item) => map.type !== 'tower' || showSecrets || !towerFloorAt(map, item.position)?.secret,
  );
}
