import type { Cavern } from '../model';
import type { ArrangementAdapter } from './arrangement';
import { cavernBase, cavernInstances, orderedCavernObjects } from './cavern-document';
import { cavernSelections, cavernObjectLock, cavernPlacementError } from './cavern-rules';
import { cavernCapability, isCavernSurface } from './cavern-catalog';

export const CAVERN_EDITOR: ArrangementAdapter<Cavern, never> = {
  base: cavernBase,
  groups: () => [],
  instances: cavernInstances,
  ordered: orderedCavernObjects,
  selections: cavernSelections,
  lock: cavernObjectLock,
  capability: cavernCapability,
  surface: isCavernSurface,
  rotatable: () => false,
  placementError: cavernPlacementError,
  unsupportedObject: 'That object cannot be added individually to a cavern.',
  unsupportedRotation: 'This cavern has no complete additions to rotate.',
};
