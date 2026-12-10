import { MAP_EDITORS } from './map-editors';
import type { ObjectCommand, ObjectEditResult } from './object-command';
import type { EditableMapDocument } from './document';
import { assertNever } from '../model';

export type MapEditResult = ObjectEditResult<EditableMapDocument>;
export function applyEditorCommand(
  map: EditableMapDocument,
  command: ObjectCommand,
): MapEditResult {
  switch (map.type) {
    case 'dungeon':
      return MAP_EDITORS.dungeon.apply(map, command);
    case 'forest':
      return MAP_EDITORS.forest.apply(map, command);
    case 'tower':
      return MAP_EDITORS.tower.apply(map, command);
    case 'courtyard':
      return MAP_EDITORS.courtyard.apply(map, command);
    default:
      return assertNever(map);
  }
}
export function proposeEditorCommand(
  map: EditableMapDocument,
  command: ObjectCommand,
): MapEditResult {
  switch (map.type) {
    case 'dungeon':
      return MAP_EDITORS.dungeon.propose(map, command);
    case 'forest':
      return MAP_EDITORS.forest.propose(map, command);
    case 'tower':
      return MAP_EDITORS.tower.propose(map, command);
    case 'courtyard':
      return MAP_EDITORS.courtyard.propose(map, command);
    default:
      return assertNever(map);
  }
}
