import type { Cavern } from '../model';
import type { AuthoredCavern } from './cavern-document';
import { CAVERN_EDITOR } from './cavern-adapter';
import { parseArrangementEdits } from './parse-arrangement-edits';

export function parseCavernEdits(
  base: Cavern,
  value: unknown,
  allowedKinds: readonly string[],
): AuthoredCavern | undefined {
  return parseArrangementEdits(base, value, CAVERN_EDITOR, { allowedKinds });
}
