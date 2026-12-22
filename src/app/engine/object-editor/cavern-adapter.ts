import type { Cavern } from '../model';
import type { ArrangementAdapter } from './arrangement';
import { cavernBase, cavernGroups, cavernInstances, orderedCavernObjects } from './cavern-document';
import type { CavernGroupId } from './cavern-document';
import { cavernSelections, cavernObjectLock, cavernPlacementError } from './cavern-rules';
import { cavernCapability, isCavernSurface } from './cavern-catalog';

export const CAVERN_EDITOR: ArrangementAdapter<Cavern, CavernGroupId> = {
  base: cavernBase,
  groups: cavernGroups,
  instances: cavernInstances,
  ordered: orderedCavernObjects,
  selections: cavernSelections,
  lock: cavernObjectLock,
  capability: cavernCapability,
  surface: isCavernSurface,
  rotatable: () => true,
  placementError: cavernPlacementError,
  unsupportedObject: 'That object cannot be added individually to a cavern.',
  unsupportedRotation: 'Choose a quarter-turn rotation for a complete cavern addition.',
};
