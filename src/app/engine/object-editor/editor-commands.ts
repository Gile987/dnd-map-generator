import { MAP_EDITORS } from './map-editors';
import type { ObjectCommand, ObjectEditResult } from './object-command';
import type { EditableMapDocument } from './document';
import { assertNever } from '../model';

export type MapEditResult = ObjectEditResult<EditableMapDocument>;
function runEditorCommand(
  map: EditableMapDocument,
  command: ObjectCommand,
  operation: 'apply' | 'propose',
): MapEditResult {
  switch (map.type) {
    case 'dungeon':
      return MAP_EDITORS.dungeon[operation](map, command);
    case 'forest':
      return MAP_EDITORS.forest[operation](map, command);
    case 'tower':
      return MAP_EDITORS.tower[operation](map, command);
    case 'courtyard':
      return MAP_EDITORS.courtyard[operation](map, command);
    case 'cavern':
      return MAP_EDITORS.cavern[operation](map, command);
    default:
      return assertNever(map);
  }
}
export function applyEditorCommand(
  map: EditableMapDocument,
  command: ObjectCommand,
): MapEditResult {
  return runEditorCommand(map, command, 'apply');
}
export function proposeEditorCommand(
  map: EditableMapDocument,
  command: ObjectCommand,
): MapEditResult {
  return runEditorCommand(map, command, 'propose');
}
