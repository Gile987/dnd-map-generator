import type { MapType, PropKind } from '../model';
import type { ObjectCapability } from '../shared-props';
import type { EditableMapDocument, AddedObject } from './document';
import type { DungeonDrawing } from './document';
import type { ForestDrawing } from './forest-document';
import type { CourtyardDrawing } from './courtyard-document';
import type { TowerDrawing } from './tower-document';
import type { CavernDrawing } from './cavern-document';
import type { ObjectCommand, ObjectEditResult } from './object-command';
import type { ObjectSelection } from './object-selection';
import { applyObjectCommand, proposeObjectCommand } from './commands';
import { applyForestCommand, proposeForestCommand } from './forest-commands';
import { applyCourtyardCommand, proposeCourtyardCommand } from './courtyard-commands';
import { applyTowerCommand, proposeTowerCommand } from './tower-commands';
import { applyCavernCommand, proposeCavernCommand } from './cavern-commands';
import { DUNGEON_PALETTE, dungeonCapability } from './catalog';
import { FOREST_PALETTE, forestCapability } from './forest-catalog';
import { COURTYARD_PALETTE, courtyardCapability } from './courtyard-catalog';
import { TOWER_PALETTE, towerCapability } from './tower-catalog';
import { CAVERN_PALETTE, cavernCapability } from './cavern-catalog';
import { dungeonInstances, resolveDungeon } from './document';
import { forestInstances, resolveForest, orderedForestObjects } from './forest-document';
import {
  courtyardInstances,
  resolveCourtyard,
  orderedCourtyardObjects,
} from './courtyard-document';
import { towerInstances, resolveTower, orderedTowerObjects } from './tower-document';
import { cavernInstances, resolveCavern, orderedCavernObjects } from './cavern-document';
import { dungeonSelections } from './dungeon-selection';
import { forestSelections } from './forest-rules';
import { courtyardSelections } from './courtyard-rules';
import { towerSelections } from './tower-rules';
import { cavernSelections } from './cavern-rules';
import { orderedDungeonObjects } from './dungeon-drawing-order';

type DocumentFor<K extends MapType> = Extract<EditableMapDocument, { type: K }>;
type DrawingFor<K extends MapType> = {
  dungeon: DungeonDrawing;
  forest: ForestDrawing;
  courtyard: CourtyardDrawing;
  tower: TowerDrawing;
  cavern: CavernDrawing;
}[K];
interface MapEditor<K extends MapType> {
  readonly apply: (map: DocumentFor<K>, command: ObjectCommand) => ObjectEditResult<DocumentFor<K>>;
  readonly propose: (
    map: DocumentFor<K>,
    command: ObjectCommand,
  ) => ObjectEditResult<DocumentFor<K>>;
  readonly instances: (map: DocumentFor<K>) => readonly AddedObject[];
  readonly selections: (map: DocumentFor<K>) => readonly ObjectSelection[];
  readonly palette: readonly {
    readonly kind: PropKind;
    readonly blocking: boolean;
    readonly label: string;
  }[];
  readonly capability: (kind: PropKind) => ObjectCapability | undefined;
  readonly ordered: (map: DocumentFor<K>) => readonly AddedObject[];
  readonly resolve: (map: DocumentFor<K>) => DrawingFor<K>;
}

/** One registration point for the editor behavior of each map type. */
export const MAP_EDITORS = {
  dungeon: {
    apply: applyObjectCommand,
    propose: proposeObjectCommand,
    instances: dungeonInstances,
    selections: dungeonSelections,
    palette: DUNGEON_PALETTE,
    capability: dungeonCapability,
    ordered: (map) =>
      orderedDungeonObjects(
        dungeonInstances(map),
        map.objectEdits?.version === 5 ? map.objectEdits.order : [],
      ),
    resolve: resolveDungeon,
  },
  forest: {
    apply: applyForestCommand,
    propose: proposeForestCommand,
    instances: forestInstances,
    selections: forestSelections,
    palette: FOREST_PALETTE,
    capability: forestCapability,
    ordered: orderedForestObjects,
    resolve: resolveForest,
  },
  courtyard: {
    apply: applyCourtyardCommand,
    propose: proposeCourtyardCommand,
    instances: courtyardInstances,
    selections: courtyardSelections,
    palette: COURTYARD_PALETTE,
    capability: courtyardCapability,
    ordered: orderedCourtyardObjects,
    resolve: resolveCourtyard,
  },
  tower: {
    apply: applyTowerCommand,
    propose: proposeTowerCommand,
    instances: towerInstances,
    selections: towerSelections,
    palette: TOWER_PALETTE,
    capability: towerCapability,
    ordered: orderedTowerObjects,
    resolve: resolveTower,
  },
  cavern: {
    apply: applyCavernCommand,
    propose: proposeCavernCommand,
    instances: cavernInstances,
    selections: cavernSelections,
    palette: CAVERN_PALETTE,
    capability: cavernCapability,
    ordered: orderedCavernObjects,
    resolve: resolveCavern,
  },
} satisfies { readonly [K in MapType]: MapEditor<K> };
