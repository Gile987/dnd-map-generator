import { MAP_EDITORS } from './map-editors';
import type { ObjectCommand, ObjectEditResult } from './object-command';
import type { EditableMapDocument } from './document';
import { assertNever } from '../model';
import type { Point, PropKind, QuarterTurn } from '../model';
import { MAX_AUTHORED_OBJECTS } from './object-command';

export interface PaintCommand {
  readonly kind: 'paint';
  readonly propKind: PropKind;
  readonly targets: readonly Point[];
  readonly floor?: number;
  readonly rotation?: QuarterTurn;
}
export type EditorCommand = ObjectCommand | PaintCommand;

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
  command: EditorCommand,
): MapEditResult {
  if (command.kind === 'paint') {
    if (!command.targets.length || command.targets.length > MAX_AUTHORED_OBJECTS)
      return { ok: false, error: 'Choose up to 120 squares for one brush stroke.' };
    let current = map;
    const seen = new Set<string>();
    for (const target of command.targets) {
      const key = `${target.x},${target.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const result = runEditorCommand(
        current,
        {
          kind: 'add',
          propKind: command.propKind,
          target,
          ...(command.floor === undefined ? {} : { floor: command.floor }),
          ...(command.rotation === undefined ? {} : { rotation: command.rotation }),
        },
        'apply',
      );
      if (result.ok) current = result.document;
    }
    return current === map
      ? { ok: false, error: 'No valid squares in this brush stroke.' }
      : { ok: true, document: current };
  }
  return runEditorCommand(map, command, 'apply');
}
export function proposeEditorCommand(
  map: EditableMapDocument,
  command: ObjectCommand,
): MapEditResult {
  return runEditorCommand(map, command, 'propose');
}
