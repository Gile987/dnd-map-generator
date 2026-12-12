import {
  assertNever,
  DEFAULT_COURTYARD_CHARACTER,
  DEFAULT_FOREST_CHARACTER,
  DEFAULT_PRESET,
} from '../engine/model';
import type { MapDocument, MapType } from '../engine/model';
import { generateDungeon } from '../engine/generate';
import { generateForestClearing, shuffleForestDetails } from '../engine/forest-generate';
import { generateCourtyard, shuffleCourtyardDetails } from '../engine/courtyard-generate';
import { generateTower, shuffleTowerDetails } from '../engine/tower';
import { shuffleDetails } from '../engine/decoration';
import { withDoorStates } from '../engine/dungeon-doors';
import { dungeonBase } from '../engine/object-editor/document';
import { forestBase } from '../engine/object-editor/forest-document';
import { courtyardBase } from '../engine/object-editor/courtyard-document';
import { towerBase } from '../engine/object-editor/tower-document';
import { cavernBase } from '../engine/object-editor/cavern-document';
import { generateCavern, shuffleCavernDetails } from '../engine/cavern-generate';
import {
  dungeonDraftForMap,
  forestDraftForMap,
  courtyardDraftForMap,
  towerDraftForMap,
  cavernDraftForMap,
} from './settings-draft';
import type { SettingsDrafts } from './settings-draft';
import type { MapCollection } from './map-settings';

type MapFor<K extends MapType> = MapCollection[K];
interface MapLifecycle<K extends MapType> {
  readonly initial: () => MapFor<K>;
  readonly draft: (map: MapFor<K>) => SettingsDrafts[K];
  readonly shuffle: (map: MapFor<K>) => MapFor<K>;
}

function requireMap<T>(result: { ok: true; map: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.map;
}

/** Initial settings, draft restoration, and detail shuffle for each map. */
export const MAP_LIFECYCLE = {
  dungeon: {
    initial: () =>
      requireMap(
        generateDungeon({
          seed: 'mosslit-sanctum',
          roomCount: 6,
          density: 'Balanced',
          preset: DEFAULT_PRESET,
        }),
      ),
    draft: dungeonDraftForMap,
    shuffle: (map) => withDoorStates(shuffleDetails(dungeonBase(map)), map.doorStates),
  },
  forest: {
    initial: () =>
      requireMap(
        generateForestClearing({
          seed: 'mosslit-sanctum',
          density: 'Balanced',
          character: DEFAULT_FOREST_CHARACTER,
        }),
      ),
    draft: forestDraftForMap,
    shuffle: (map) => shuffleForestDetails(forestBase(map)),
  },
  courtyard: {
    initial: () =>
      requireMap(
        generateCourtyard({
          seed: 'ivy-court',
          density: 'Balanced',
          character: DEFAULT_COURTYARD_CHARACTER,
          fountain: false,
        }),
      ),
    draft: courtyardDraftForMap,
    shuffle: (map) => shuffleCourtyardDetails(courtyardBase(map)),
  },
  tower: {
    initial: () =>
      requireMap(
        generateTower({
          seed: 'astral-watch',
          floorCount: 4,
          portalFloor: null,
          laboratoryFloor: null,
          density: 'Balanced',
        }),
      ),
    draft: towerDraftForMap,
    shuffle: (map) => shuffleTowerDetails(towerBase(map)),
  },
  cavern: {
    initial: () =>
      requireMap(
        generateCavern({ seed: 'echoing-depths', density: 'Balanced', character: 'Limestone' }),
      ),
    draft: cavernDraftForMap,
    shuffle: (map) => shuffleCavernDetails(cavernBase(map)),
  },
} satisfies { readonly [K in MapType]: MapLifecycle<K> };

export function initialMaps(): MapCollection {
  return {
    dungeon: MAP_LIFECYCLE.dungeon.initial(),
    forest: MAP_LIFECYCLE.forest.initial(),
    courtyard: MAP_LIFECYCLE.courtyard.initial(),
    tower: MAP_LIFECYCLE.tower.initial(),
    cavern: MAP_LIFECYCLE.cavern.initial(),
  };
}

export function initialDrafts(maps: MapCollection): SettingsDrafts {
  return {
    dungeon: MAP_LIFECYCLE.dungeon.draft(maps.dungeon),
    forest: MAP_LIFECYCLE.forest.draft(maps.forest),
    courtyard: MAP_LIFECYCLE.courtyard.draft(maps.courtyard),
    tower: MAP_LIFECYCLE.tower.draft(maps.tower),
    cavern: MAP_LIFECYCLE.cavern.draft(maps.cavern),
  };
}

export function draftsForMap(drafts: SettingsDrafts, map: MapDocument): SettingsDrafts {
  switch (map.type) {
    case 'dungeon':
      return { ...drafts, dungeon: MAP_LIFECYCLE.dungeon.draft(map) };
    case 'forest':
      return { ...drafts, forest: MAP_LIFECYCLE.forest.draft(map) };
    case 'courtyard':
      return { ...drafts, courtyard: MAP_LIFECYCLE.courtyard.draft(map) };
    case 'tower':
      return { ...drafts, tower: MAP_LIFECYCLE.tower.draft(map) };
    case 'cavern':
      return { ...drafts, cavern: MAP_LIFECYCLE.cavern.draft(map) };
    default:
      return assertNever(map);
  }
}

export function shuffleMap(map: MapDocument): MapDocument {
  switch (map.type) {
    case 'dungeon':
      return MAP_LIFECYCLE.dungeon.shuffle(map);
    case 'forest':
      return MAP_LIFECYCLE.forest.shuffle(map);
    case 'courtyard':
      return MAP_LIFECYCLE.courtyard.shuffle(map);
    case 'tower':
      return MAP_LIFECYCLE.tower.shuffle(map);
    case 'cavern':
      return MAP_LIFECYCLE.cavern.shuffle(map);
    default:
      return assertNever(map);
  }
}
