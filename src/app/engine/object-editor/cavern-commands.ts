import type { CavernDocument } from './cavern-document';
import { CAVERN_EDITOR } from './cavern-adapter';
import { proposeArrangementCommand, applyArrangementCommand } from './arrangement-commands';
import type { ObjectCommand, ObjectEditResult } from './object-command';

export type CavernEditResult = ObjectEditResult<CavernDocument>;

export function proposeCavernCommand(
  map: CavernDocument,
  command: ObjectCommand,
): CavernEditResult {
  return proposeArrangementCommand(map, command, CAVERN_EDITOR);
}

export function applyCavernCommand(map: CavernDocument, command: ObjectCommand): CavernEditResult {
  return applyArrangementCommand(map, command, CAVERN_EDITOR);
}
