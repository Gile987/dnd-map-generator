import { applyTowerCommand, proposeTowerCommand } from './tower-commands';
import { applyForestCommand, proposeForestCommand } from './forest-commands';
import { applyObjectCommand, proposeObjectCommand } from './commands';
import { applyCourtyardCommand, proposeCourtyardCommand } from './courtyard-commands';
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
      return applyObjectCommand(map, command);
    case 'forest':
      return applyForestCommand(map, command);
    case 'tower':
      return applyTowerCommand(map, command);
    case 'courtyard':
      return applyCourtyardCommand(map, command);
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
      return proposeObjectCommand(map, command);
    case 'forest':
      return proposeForestCommand(map, command);
    case 'tower':
      return proposeTowerCommand(map, command);
    case 'courtyard':
      return proposeCourtyardCommand(map, command);
    default:
      return assertNever(map);
  }
}
