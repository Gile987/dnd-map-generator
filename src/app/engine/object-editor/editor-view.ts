import { objectRotation } from './object-rotation';
import { towerFloorAt } from '../tower';
import { MAP_EDITORS } from './map-editors';
import type { EditableMapDocument } from './document';
import { assertNever } from '../model';
import type { MapDocument, PropKind } from '../model';
import type { ObjectSelection } from './object-selection';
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
    || map.type === 'cavern'
  );
}
export function editorInstances(map: EditableMapDocument) {
  switch (map.type) {
    case 'dungeon':
      return MAP_EDITORS.dungeon.instances(map);
    case 'forest':
      return MAP_EDITORS.forest.instances(map);
    case 'tower':
      return MAP_EDITORS.tower.instances(map);
    case 'courtyard':
      return MAP_EDITORS.courtyard.instances(map);
    case 'cavern':
      return MAP_EDITORS.cavern.instances(map);
    default:
      return assertNever(map);
  }
}
export function editorSelections(map: EditableMapDocument): readonly EditorSelection[] {
  const selections = (() => {
    switch (map.type) {
      case 'dungeon':
        return MAP_EDITORS.dungeon.selections(map);
      case 'forest':
        return MAP_EDITORS.forest.selections(map);
      case 'tower':
        return MAP_EDITORS.tower.selections(map);
      case 'courtyard':
        return MAP_EDITORS.courtyard.selections(map);
      case 'cavern':
        return MAP_EDITORS.cavern.selections(map);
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
  return MAP_EDITORS[map.type].palette;
}
export function editorObjectLabel(map: EditableMapDocument, kind: PropKind): string {
  return MAP_EDITORS[map.type].capability(kind)?.label ?? kind;
}
export function editorOrderedObjects(map: EditableMapDocument) {
  switch (map.type) {
    case 'dungeon':
      return MAP_EDITORS.dungeon.ordered(map);
    case 'forest':
      return MAP_EDITORS.forest.ordered(map);
    case 'tower':
      return MAP_EDITORS.tower.ordered(map);
    case 'courtyard':
      return MAP_EDITORS.courtyard.ordered(map);
    case 'cavern':
      return MAP_EDITORS.cavern.ordered(map);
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
      return MAP_EDITORS.dungeon.resolve(map);
    case 'forest':
      return MAP_EDITORS.forest.resolve(map);
    case 'tower':
      return MAP_EDITORS.tower.resolve(map);
    case 'courtyard':
      return MAP_EDITORS.courtyard.resolve(map);
    case 'cavern':
      return MAP_EDITORS.cavern.resolve(map);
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
