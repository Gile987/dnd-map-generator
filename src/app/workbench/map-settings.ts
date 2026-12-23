import { DEFAULT_TOWER_STAIR_STYLE, towerStairStyle } from '../engine/tower';
import type { TowerDocument } from '../engine/object-editor/tower-document';
import type { ForestDocument } from '../engine/object-editor/forest-document';
import type { CourtyardDocument } from '../engine/object-editor/courtyard-document';
import type { CavernDocument } from '../engine/object-editor/cavern-document';
import type { DungeonDocument, MapType } from '../engine/model';
import { assertNever } from '../engine/model';
import type {
  CourtyardDraft,
  CavernDraft,
  DungeonDraft,
  ForestDraft,
  SettingsDrafts,
  TowerDraft,
} from './settings-draft';

export interface MapCollection {
  readonly dungeon: DungeonDocument;
  readonly forest: ForestDocument;
  readonly courtyard: CourtyardDocument;
  readonly tower: TowerDocument;
  readonly cavern: CavernDocument;
}

export interface MapSettingsState {
  readonly layoutPending: boolean;
  readonly pending: boolean;
}

type DraftFor<K extends MapType> = SettingsDrafts[K];
type MapFor<K extends MapType> = MapCollection[K];
type MapSettingsDefinition<K extends MapType> = (
  draft: DraftFor<K>,
  map: MapFor<K>,
) => MapSettingsState;

/** Each map supplies its own settings comparison; shared session behavior reads one result. */
export const MAP_SETTINGS = {
  dungeon: (draft: DungeonDraft, map: DungeonDocument): MapSettingsState => {
    const layoutPending =
      draft.seed.trim() !== map.seed ||
      !/^\d+$/.test(draft.rooms) ||
      Number(draft.rooms) !== map.layout.rooms.length;
    const decoration = map.decoration;
    return {
      layoutPending,
      pending:
        layoutPending ||
        draft.density !== decoration.density ||
        draft.preset !== decoration.preset ||
        (draft.roomTheme ?? 'General rooms') !== (decoration.roomTheme ?? 'General rooms') ||
        Boolean(draft.ritual) !== Boolean(decoration.ritual) ||
        (draft.furniture ?? 'None') !== (decoration.furniture ?? 'None') ||
        (draft.landmark ?? 'None') !== (decoration.landmark ?? 'None') ||
        (draft.scene ?? 'None') !== (decoration.scene ?? 'None'),
    };
  },
  forest: (draft: ForestDraft, map: ForestDocument): MapSettingsState => {
    const layoutPending = draft.seed.trim() !== map.seed;
    const decoration = map.decoration;
    return {
      layoutPending,
      pending:
        layoutPending ||
        draft.density !== decoration.density ||
        draft.character !== decoration.character ||
        (draft.landmark ?? 'None') !== (decoration.landmark ?? 'None') ||
        (draft.scene ?? 'None') !== (decoration.scene ?? 'None') ||
        Boolean(draft.fallenTree) !== Boolean(decoration.fallenTree),
    };
  },
  courtyard: (draft: CourtyardDraft, map: CourtyardDocument): MapSettingsState => {
    const layoutPending = draft.seed.trim() !== map.seed;
    const decoration = map.decoration;
    return {
      layoutPending,
      pending:
        layoutPending ||
        draft.density !== decoration.density ||
        draft.character !== decoration.character ||
        draft.fountain !== decoration.fountain ||
        Boolean(draft.wagon) !== Boolean(decoration.wagon) ||
        Boolean(draft.well) !== Boolean(decoration.well) ||
        Boolean(draft.market) !== Boolean(decoration.market),
    };
  },
  tower: (draft: TowerDraft, map: TowerDocument): MapSettingsState => {
    const layoutPending =
      (draft.stairStyle ?? DEFAULT_TOWER_STAIR_STYLE) !== towerStairStyle(map) ||
      draft.seed.trim() !== map.seed ||
      !/^\d+$/.test(draft.floors) ||
      Number(draft.floors) !== map.layout.floors.length ||
      (draft.portalFloor === 'none' ? null : Number(draft.portalFloor)) !== map.layout.portalFloor;
    const decoration = map.decoration;
    return {
      layoutPending,
      pending:
        layoutPending ||
        draft.density !== decoration.density ||
        (draft.laboratoryFloor === 'none'
          ? null
          : /^\d+$/.test(draft.laboratoryFloor)
            ? Number(draft.laboratoryFloor)
            : NaN) !== (decoration.laboratoryFloor ?? null) ||
        (draft.observatoryFloor === 'none'
          ? null
          : /^\d+$/.test(draft.observatoryFloor)
            ? Number(draft.observatoryFloor)
            : NaN) !== (decoration.observatoryFloor ?? null),
    };
  },
  cavern: (draft: CavernDraft, map: CavernDocument): MapSettingsState => {
    const layoutPending = draft.seed.trim() !== map.seed;
    return {
      layoutPending,
      pending:
        layoutPending ||
        draft.density !== map.decoration.density ||
        draft.character !== map.decoration.character ||
        Boolean(draft.crystalGrotto) !== Boolean(map.decoration.crystalGrotto) ||
        Boolean(draft.shallowPool) !== Boolean(map.decoration.shallowPool) ||
        Boolean(draft.deepPool) !== Boolean(map.decoration.deepPool),
    };
  },
} satisfies { readonly [K in MapType]: MapSettingsDefinition<K> };

export function mapSettingsState(
  type: MapType,
  drafts: SettingsDrafts,
  maps: MapCollection,
): MapSettingsState {
  switch (type) {
    case 'dungeon':
      return MAP_SETTINGS.dungeon(drafts.dungeon, maps.dungeon);
    case 'forest':
      return MAP_SETTINGS.forest(drafts.forest, maps.forest);
    case 'courtyard':
      return MAP_SETTINGS.courtyard(drafts.courtyard, maps.courtyard);
    case 'tower':
      return MAP_SETTINGS.tower(drafts.tower, maps.tower);
    case 'cavern':
      return MAP_SETTINGS.cavern(drafts.cavern, maps.cavern);
    default:
      return assertNever(type);
  }
}
