import { towerStairStyle, TOWER_STAIR_LABELS } from '../engine/tower';
import { LANDMARK_CATALOG } from '../engine/landmark-catalog';
import type { MapDocument } from '../engine/model';
import { assertNever } from '../engine/model';
import { parseSavedMapBody } from './map-schema';
import type { SaveVocabulary } from './map-schema';

export const SAVE_FORMAT_VERSION = '42.0.0';
export const SAVE_STORAGE_KEY = 'encounter-map-forge.saves';
export const BACKUP_FORMAT = 'encounter-map-forge-saves';
export const NAME_MAX = 64;

export interface SavedMap {
  readonly id: string;
  readonly name: string;
  readonly favorite: boolean;
  readonly savedAt: string;
  readonly saveFormatVersion: string;
  readonly thumbnail: string;
  readonly map: MapDocument;
}

export interface SaveBundle {
  readonly format: typeof BACKUP_FORMAT;
  readonly saveFormatVersion: string;
  readonly exportedAt: string;
  readonly maps: readonly SavedMap[];
}

export type ParseResult =
  | { readonly ok: true; readonly maps: readonly SavedMap[]; readonly skipped: number }
  | { readonly ok: false; readonly error: string };

const CURRENT_VOCABULARY: SaveVocabulary = {
  mapTypes: ['dungeon', 'forest', 'courtyard', 'tower', 'cavern'],
  densities: ['Sparse', 'Balanced', 'Cluttered'],
  presets: ['Mosslit', 'Crypt', 'Storehouse', 'Sanctuary'],
  forestCharacters: ['Verdant', 'Autumn', 'Pines', 'Fey'],
  courtyardCharacters: ['Overgrown', 'Sunbleached', 'Frostbound', 'Desecrated'],
  cavernCharacters: ['Limestone', 'Fungal'],
  cavernCrystalGrottos: [true],
  cavernShallowPools: [true],
  cavernDeepPools: [true],
  forestScenes: ['None', 'Abandoned camp'],
  forestLandmarks: ['None', 'standing-stone-circle'],
  dungeonRoomThemes: ['General rooms', 'Mixed rooms', 'Barracks', 'Storerooms'],
  dungeonScenes: ['None', 'Forgotten study'],
  dungeonLandmarks: ['None', 'weathered-statue'],
  dungeonFurniture: ['None', 'dining-table'],
  courtyardFountains: [false, true],
  courtyardWagons: [true],
  courtyardWells: [true],
  courtyardMarkets: [true],
  forestFallenTrees: [true],
  studySurfaces: [1],
  forestSurfaces: [1],
  towerStairStyles: ['separate', 'spiral'],
  towerLaboratoryFloors: [1, 2, 3, 4, 5, 6, 7, 8],
  towerObservatoryFloors: [1, 2, 3, 4, 5, 6, 7, 8],
  dungeonRituals: [false, true],
  objectEditVersions: [4, 5],
  dungeonRoomLocks: true,
  doorStateVersions: [1],
  courtyardEditVersions: [1, 2],
  forestEditVersions: [1],
  towerEditVersions: [1, 2],
  cavernEditVersions: [1],
  propKinds: [
    'crate',
    'barrel',
    'rubble',
    'rug',
    'sconce',
    'moss',
    'sarcophagus',
    'vine',
    'broken_column',
    'tree',
    'boulder',
    'fern',
    'mushroom',
    'bush',
    'log',
    'stump',
    'flower',
    'tent',
    'bedroll',
    'fire_ring',
    'supply_bundle',
    'desk',
    'bookshelf',
    'scroll_case',
    'standing_stone',
    'weathered_statue',
    'dining_table',
    'low_rubble',
    'dry_fountain',
    'ritual_altar',
    'ritual_candles',
    'ritual_offering',
    'cauldron',
    'telescope',
    'star_chart_table',
    'instrument_cabinet',
    'star_charts',
    'collapsed_wagon',
    'wagon_wheel',
    'spilled_crate',
    'spilled_goods',
    'fallen_trunk',
    'fallen_roots',
    'fallen_branch',
    'fallen_fungi',
    'stone_well',
    'market_stall',
    'market_crate',
    'market_barrel',
    'market_goods',
    'abandoned_brazier',
    'stalagmite',
    'crystal_grotto',
    'shallow_pool',
    'deep_pool',
    'treasure_chest',
    'supply_sacks',
    'weapon_rack',
    'wooden_bench',
    'wooden_bed',
    'small_table',
    'ruined_shrine',
  ],
  propFootprints: {
    wooden_bed: { width: 2, height: 1, rotations: [0, 1, 2, 3] },
    wooden_bench: { width: 2, height: 1, rotations: [0, 1, 2, 3] },
    dining_table: { width: 2, height: 1, rotations: [0, 1, 2, 3] },
    dry_fountain: { width: 3, height: 3, rotations: [0] },
    collapsed_wagon: { width: 3, height: 2, rotations: [0, 1] },
    fallen_trunk: { width: 4, height: 1, rotations: [0, 1] },
    stone_well: { width: 2, height: 2, rotations: [0] },
    market_stall: { width: 3, height: 2, rotations: [0] },
    crystal_grotto: { width: 2, height: 2, rotations: [0] },
    shallow_pool: {
      width: 4,
      height: 2,
      rotations: [0],
      sizes: [
        { width: 4, height: 2 },
        { width: 3, height: 2 },
        { width: 5, height: 2 },
        { width: 4, height: 3 },
      ],
    },
    deep_pool: {
      width: 3,
      height: 2,
      rotations: [0],
      sizes: [
        { width: 3, height: 2 },
        { width: 2, height: 2 },
        { width: 4, height: 2 },
        { width: 3, height: 3 },
      ],
    },
  },
};

export function saveVocabulary(version: unknown): SaveVocabulary | undefined {
  return version === SAVE_FORMAT_VERSION ? CURRENT_VOCABULARY : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseSavedMap(value: unknown): SavedMap | undefined {
  if (!isObject(value)) return undefined;
  const { id, name, favorite, savedAt, saveFormatVersion, thumbnail, map } = value;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) return undefined;
  if (typeof name !== 'string' || !name.trim() || name.length > NAME_MAX) return undefined;
  if (typeof favorite !== 'boolean') return undefined;
  if (typeof savedAt !== 'string') return undefined;
  if (typeof thumbnail !== 'string' || !thumbnail.startsWith('data:image/')) return undefined;
  const vocabulary = saveVocabulary(saveFormatVersion);
  if (!vocabulary) return undefined;
  const parsedMap = parseSavedMapBody(map, vocabulary);
  if (!parsedMap) return undefined;
  return {
    id,
    name,
    favorite,
    savedAt,
    saveFormatVersion: SAVE_FORMAT_VERSION,
    thumbnail,
    map: parsedMap,
  };
}

export function parseBundle(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That backup is not valid JSON.' };
  }
  if (!isObject(data)) return { ok: false, error: 'That backup is not a valid map library.' };
  if (data['format'] !== BACKUP_FORMAT) {
    return { ok: false, error: 'That file is not an Encounter Map Forge backup.' };
  }
  if (!saveVocabulary(data['saveFormatVersion'])) {
    return {
      ok: false,
      error: 'That backup uses a save format this version of Encounter Map Forge cannot read.',
    };
  }
  const raw = data['maps'];
  if (!Array.isArray(raw)) return { ok: false, error: 'That backup is not a valid map library.' };
  const maps: SavedMap[] = [];
  let skipped = 0;
  for (const entry of raw) {
    const record = parseSavedMap(entry);
    if (record) maps.push(record);
    else skipped++;
  }
  if (maps.length === 0) {
    return {
      ok: false,
      error:
        skipped > 0
          ? 'None of the maps in that backup could be read. They may use an unsupported save format.'
          : 'That backup does not contain any maps.',
    };
  }
  return { ok: true, maps, skipped };
}

export function serializeBundle(maps: readonly SavedMap[]): string {
  const bundle: SaveBundle = {
    format: BACKUP_FORMAT,
    saveFormatVersion: SAVE_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    maps,
  };
  return JSON.stringify(bundle, null, 2);
}

export function normalizeName(name: string): string {
  return name.trim().slice(0, NAME_MAX);
}

export function sharedMapFilename(name: string): string {
  const slug =
    name
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, NAME_MAX) || 'map';
  return `encounter-map-${slug}.json`;
}

export function duplicateName(name: string): string {
  const suffix = ' (copy)';
  return `${name.slice(0, NAME_MAX - suffix.length)}${suffix}`;
}

export function defaultMapName(map: MapDocument): string {
  const suffix = (() => {
    switch (map.type) {
      case 'tower':
        return ' tower';
      case 'courtyard':
        return ' courtyard';
      case 'dungeon':
        return ' dungeon';
      case 'forest':
        return ' clearing';
      case 'cavern':
        return ' cavern';
      default:
        return assertNever(map);
    }
  })();
  return `${map.seed.slice(0, NAME_MAX - suffix.length)}${suffix}`;
}

export function makeSavedMap(
  map: MapDocument,
  name: string,
  thumbnail: string,
  id: string,
  savedAt: string,
): SavedMap {
  const finalName = normalizeName(name) || defaultMapName(map);
  return {
    id,
    name: finalName,
    favorite: false,
    savedAt,
    saveFormatVersion: SAVE_FORMAT_VERSION,
    thumbnail,
    map,
  };
}

export function mapSummary(map: MapDocument): string {
  if (map.type === 'cavern')
    return `${map.objectEdits ? 'Customized · ' : ''}${map.decoration.character} cavern${map.decoration.crystalGrotto ? ' · Crystal grotto' : ''}${map.decoration.shallowPool ? ' · Shallow pool' : ''}${map.decoration.deepPool ? ' · Deep pool' : ''} · ${map.decoration.density} r${map.decoration.revision}`;
  if (map.type === 'tower')
    return `${map.objectEdits ? 'Customized · ' : ''}${map.layout.floors.length} floors · ${TOWER_STAIR_LABELS[towerStairStyle(map)]} · Wizard’s tower${map.decoration.laboratoryFloor !== undefined ? ' · Laboratory on floor ' + map.decoration.laboratoryFloor : ''}${map.decoration.observatoryFloor !== undefined ? ' · Observatory on floor ' + map.decoration.observatoryFloor : ''} · ${map.decoration.density} r${map.decoration.revision}`;
  if (map.type === 'courtyard')
    return `${map.objectEdits ? 'Customized · ' : ''}${map.decoration.character} ruin${map.decoration.fountain ? ' · Dry fountain' : ''}${map.decoration.wagon ? ' · Collapsed wagon' : ''}${map.decoration.well ? ' · Stone well' : ''}${map.decoration.market ? ' · Ruined market' : ''} · ${map.decoration.density} r${map.decoration.revision}`;
  if (map.type === 'dungeon') {
    const scene = map.decoration.scene === 'Forgotten study' ? ' · Forgotten study' : '';
    return `${map.objectEdits ? 'Customized · ' : ''}${map.layout.rooms.length} rooms · ${map.decoration.preset}${map.decoration.roomTheme ? ' · ' + map.decoration.roomTheme : ''}${map.decoration.ritual ? ' · Ritual site' : ''}${map.decoration.furniture === 'dining-table' ? ' · Dining table' : ''}${map.decoration.landmark && map.decoration.landmark !== 'None' ? ' · ' + LANDMARK_CATALOG[map.decoration.landmark].label : ''}${scene} · ${map.decoration.density} r${map.decoration.revision}`;
  }
  if (map.type !== 'forest') return assertNever(map);
  const scene = map.decoration.scene === 'Abandoned camp' ? ' · Abandoned camp' : '';
  return `${map.objectEdits ? 'Customized · ' : ''}${map.decoration.character}${map.decoration.landmark && map.decoration.landmark !== 'None' ? ' · ' + LANDMARK_CATALOG[map.decoration.landmark].label : ''}${scene}${map.decoration.fallenTree ? ' · Fallen ancient tree' : ''} · ${map.decoration.density} r${map.decoration.revision}`;
}

export function uniqueById(
  maps: readonly SavedMap[],
  existingIds: ReadonlySet<string>,
): { fresh: SavedMap[]; skipped: number } {
  const seen = new Set(existingIds);
  const fresh: SavedMap[] = [];
  let skipped = 0;
  for (const record of maps) {
    if (seen.has(record.id)) {
      skipped++;
      continue;
    }
    seen.add(record.id);
    fresh.push(record);
  }
  return { fresh, skipped };
}
